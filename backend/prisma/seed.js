// Gymlane seed — creates roles, an admin, a receptionist, a trainer,
// membership plans and a few sample members with subscriptions.
// Run: npm run prisma:seed
// Default logins (change in production):
//   admin@gymlane.local / Admin@123
//   reception@gymlane.local / Reception@123
//   trainer@gymlane.local / Trainer@123
//   member@gymlane.local / Member@123

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const prisma = new PrismaClient();

function membershipId(seq) {
  return `GYM-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
}

async function main() {
  // Roles
  const roles = {};
  for (const name of ['ADMIN', 'MEMBER', 'TRAINER', 'RECEPTIONIST']) {
    roles[name] = await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} role` },
    });
  }

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  // Admin user
  const admin = await prisma.user.upsert({
    where: { email: 'admin@gymlane.local' },
    update: {},
    create: {
      email: 'admin@gymlane.local',
      passwordHash: hash('Admin@123'),
      fullName: 'Gym Owner',
      phone: '9876543210',
      roleId: roles.ADMIN.id,
    },
  });

  // Receptionist
  const reception = await prisma.user.upsert({
    where: { email: 'reception@gymlane.local' },
    update: {},
    create: {
      email: 'reception@gymlane.local',
      passwordHash: hash('Reception@123'),
      fullName: 'Reception Desk',
      phone: '9876543211',
      roleId: roles.RECEPTIONIST.id,
    },
  });
  await prisma.receptionist.upsert({
    where: { userId: reception.id },
    update: {},
    create: { userId: reception.id, shift: 'MORNING' },
  });

  // Trainer
  const trainerUser = await prisma.user.upsert({
    where: { email: 'trainer@gymlane.local' },
    update: {},
    create: {
      email: 'trainer@gymlane.local',
      passwordHash: hash('Trainer@123'),
      fullName: 'Arjun Fitness',
      phone: '9876543212',
      roleId: roles.TRAINER.id,
    },
  });
  const trainer = await prisma.trainer.upsert({
    where: { userId: trainerUser.id },
    update: {},
    create: {
      userId: trainerUser.id,
      specialization: 'Strength & Conditioning',
      experienceYears: 5,
      certifications: 'ACE Certified',
      bio: 'Strength coach with 5 years of experience.',
    },
  });

  // Membership plans
  const plans = {};
  const planDefs = [
    { name: 'Monthly', type: 'MONTHLY', durationDays: 30, price: 1500 },
    { name: 'Quarterly', type: 'QUARTERLY', durationDays: 90, price: 4000 },
    { name: 'Half-yearly', type: 'HALF_YEARLY', durationDays: 180, price: 7500 },
    { name: 'Yearly', type: 'YEARLY', durationDays: 365, price: 12000 },
    { name: 'Personal Training', type: 'PERSONAL_TRAINING', durationDays: 30, price: 6000 },
  ];
  for (const p of planDefs) {
    plans[p.type] = await prisma.membershipPlan.upsert({
      where: { id: 0 },
      update: {},
      create: p,
    }).catch(async () => {
      const existing = await prisma.membershipPlan.findFirst({ where: { type: p.type } });
      return existing || prisma.membershipPlan.create({ data: p });
    });
  }

  // Sample members
  const members = [
    { name: 'Rahul Sharma', email: 'member@gymlane.local', pw: 'Member@123', plan: 'MONTHLY', phone: '9876543213' },
    { name: 'Priya Patel', email: 'priya@gymlane.local', pw: 'Member@123', plan: 'QUARTERLY', phone: '9876543214' },
    { name: 'Amit Verma', email: 'amit@gymlane.local', pw: 'Member@123', plan: 'YEARLY', phone: '9876543215' },
  ];
  let seq = 1;
  for (const m of members) {
    const user = await prisma.user.upsert({
      where: { email: m.email },
      update: {},
      create: {
        email: m.email,
        passwordHash: hash(m.pw),
        fullName: m.name,
        phone: m.phone,
        roleId: roles.MEMBER.id,
      },
    });
    const member = await prisma.member.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        membershipId: membershipId(seq),
        qrToken: crypto.randomBytes(24).toString('hex'),
        gender: 'Male',
        heightCm: 175,
        weightKg: 72,
        fitnessGoal: 'Muscle gain',
        status: 'ACTIVE',
      },
    });
    seq += 1;

    const plan = plans[m.plan];
    const start = new Date();
    const end = new Date(start);
    end.setDate(end.getDate() + plan.durationDays);
    const existingSub = await prisma.subscription.findFirst({
      where: { memberId: member.id, status: 'ACTIVE' },
    });
    if (!existingSub) {
      await prisma.subscription.create({
        data: {
          memberId: member.id,
          planId: plan.id,
          startDate: start,
          endDate: end,
          status: 'ACTIVE',
          pricePaid: plan.price,
        },
      });
    }

    // Assign the trainer to the first member
    if (m.email === 'member@gymlane.local') {
      await prisma.trainerAssignment.upsert({
        where: { trainerId_memberId: { trainerId: trainer.id, memberId: member.id } },
        update: {},
        create: { trainerId: trainer.id, memberId: member.id },
      });
    }
  }

  console.log('Seed complete. Admin:', admin.email);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
