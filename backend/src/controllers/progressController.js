// Fitness progress controller — weight / BMI tracking.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');

function pagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pages(total, limit) {
  return Math.ceil(total / limit);
}

async function resolveMember(req) {
  return req.profile?.member
    || (await prisma.member.findUnique({ where: { userId: req.user.id } }));
}

// BMI = weightKg / heightM^2, rounded to 1 decimal.
function computeBmi(weightKg, heightCm) {
  if (weightKg == null || heightCm == null || heightCm <= 0 || weightKg <= 0) return null;
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

function bmiCategory(bmi) {
  if (bmi == null) return null;
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

// POST /api/progress — Member logs weight/height/body-fat.
async function logProgress(req, res, next) {
  try {
    const { weightKg, heightCm, bodyFatPct, notes, recordedOn } = req.body;
    if (weightKg == null && heightCm == null && bodyFatPct == null) {
      return res.status(400).json({ error: 'At least one of weightKg, heightCm, bodyFatPct is required' });
    }
    for (const [key, val] of [['weightKg', weightKg], ['heightCm', heightCm], ['bodyFatPct', bodyFatPct]]) {
      if (val != null && (Number.isNaN(Number(val)) || Number(val) <= 0)) {
        return res.status(400).json({ error: `${key} must be a positive number` });
      }
    }
    const member = await resolveMember(req);
    if (!member) return res.status(404).json({ error: 'Member profile not found' });

    const bmi = computeBmi(
      weightKg != null ? Number(weightKg) : null,
      heightCm != null ? Number(heightCm) : null,
    );
    const entry = await prisma.fitnessProgress.create({
      data: {
        memberId: member.id,
        recordedOn: recordedOn ? new Date(recordedOn) : new Date(),
        weightKg: weightKg != null ? Number(weightKg) : null,
        heightCm: heightCm != null ? Number(heightCm) : null,
        bmi,
        bodyFatPct: bodyFatPct != null ? Number(bodyFatPct) : null,
        notes: notes || null,
      },
    });
    await audit(req.user.id, 'LOG_PROGRESS', 'fitness_progress', entry.id, `Member ${member.membershipId} logged progress${bmi != null ? ` (BMI ${bmi})` : ''}`);
    return res.status(201).json(entry);
  } catch (err) {
    return next(err);
  }
}

function progressQuery(req, memberId) {
  const { page, limit, skip } = pagination(req);
  const where = { memberId };
  return { page, limit, skip, where };
}

// GET /api/progress/me — member's own history, newest first.
async function getMyProgress(req, res, next) {
  try {
    const member = await resolveMember(req);
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    const { page, limit, skip, where } = progressQuery(req, member.id);
    const [items, total] = await Promise.all([
      prisma.fitnessProgress.findMany({ where, orderBy: { recordedOn: 'desc' }, skip, take: limit }),
      prisma.fitnessProgress.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/progress/member/:memberId — trainer/admin view.
async function getMemberProgress(req, res, next) {
  try {
    const memberId = Number(req.params.memberId);
    const member = await prisma.member.findUnique({ where: { id: memberId } });
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const { page, limit, skip, where } = progressQuery(req, memberId);
    const [items, total] = await Promise.all([
      prisma.fitnessProgress.findMany({ where, orderBy: { recordedOn: 'desc' }, skip, take: limit }),
      prisma.fitnessProgress.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/progress/summary — latest entry + 30-day weight change + BMI category.
async function getProgressSummary(req, res, next) {
  try {
    const member = await resolveMember(req);
    if (!member) return res.status(404).json({ error: 'Member profile not found' });

    const latest = await prisma.fitnessProgress.findFirst({
      where: { memberId: member.id },
      orderBy: { recordedOn: 'desc' },
    });
    if (!latest) {
      return res.json({ latest: null, weightChangeKg: null, bmiCategory: null, periodDays: 30, entriesLast30Days: 0 });
    }

    const since = new Date();
    since.setDate(since.getDate() - 30);
    const recent = await prisma.fitnessProgress.findMany({
      where: { memberId: member.id, recordedOn: { gte: since } },
      orderBy: { recordedOn: 'asc' },
    });
    const withWeight = recent.filter((e) => e.weightKg != null);
    let weightChangeKg = null;
    if (withWeight.length >= 2) {
      weightChangeKg = Math.round((withWeight[withWeight.length - 1].weightKg - withWeight[0].weightKg) * 10) / 10;
    }

    return res.json({
      latest,
      weightChangeKg,
      bmiCategory: bmiCategory(latest.bmi),
      periodDays: 30,
      entriesLast30Days: recent.length,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { logProgress, getMyProgress, getMemberProgress, getProgressSummary };
