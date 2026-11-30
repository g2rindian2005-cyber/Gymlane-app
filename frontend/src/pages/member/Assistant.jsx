// AI Fitness Assistant — member panel chat.
// A LOCAL rule-based helper: no external API key. It matches the member's
// question against a built-in knowledge base of general fitness guidance,
// and for progress questions it references the member's real data from
// GET /progress/summary (latest weight / BMI / BMI category / 30-day change).
import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, PageHeader, inputCls } from '../../components/ui';

const DISCLAIMER =
  'General wellness information only — not medical advice. Consult a doctor or certified trainer for personal guidance.';

function bmiNote(bmi) {
  if (bmi == null) return '';
  if (bmi < 18.5) return 'Below 18.5 is classed as underweight.';
  if (bmi < 25) return '18.5–24.9 is classed as the normal range.';
  if (bmi < 30) return '25–29.9 is classed as overweight.';
  return '30 and above is classed as obese.';
}

// Each rule: keywords to match + a reply function (receives live progress).
const RULES = [
  {
    keys: ['my progress', 'how am i doing', 'my bmi', 'my weight', 'my stats', 'my result', 'progress'],
    reply: (p) => {
      if (!p) return 'I could not load your progress just now — please try again in a moment.';
      if (!p.latest) {
        return 'You have no progress entries logged yet. Log your weight and height from the Progress page and I can track your BMI and weight change here.';
      }
      const l = p.latest;
      const lines = [
        `Your latest entry${l.recordedOn ? ` (${new Date(l.recordedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })})` : ''}:`,
      ];
      if (l.weightKg != null) lines.push(`• Weight: ${l.weightKg} kg`);
      if (l.bmi != null) lines.push(`• BMI: ${l.bmi} — ${p.bmiCategory || ''}. ${bmiNote(l.bmi)}`);
      if (l.bodyFatPct != null) lines.push(`• Body fat: ${l.bodyFatPct}%`);
      if (p.weightChangeKg != null) {
        const dir = p.weightChangeKg > 0 ? 'gained' : p.weightChangeKg < 0 ? 'lost' : 'held steady at';
        lines.push(`• Last 30 days: you ${dir} ${Math.abs(p.weightChangeKg)} kg.`);
      }
      if (p.entriesLast30Days != null) lines.push(`• ${p.entriesLast30Days} entr${p.entriesLast30Days === 1 ? 'y' : 'ies'} logged in the last 30 days.`);
      lines.push('Tip: weigh yourself at the same time of day, 1–2 times a week, and watch the trend over 4+ weeks rather than day-to-day changes.');
      return lines.join('\n');
    },
  },
  {
    keys: ['bmi', 'body mass'],
    reply: () =>
      'BMI (Body Mass Index) = weight in kg ÷ height in metres squared. Rough bands: below 18.5 underweight, 18.5–24.9 normal, 25–29.9 overweight, 30+ obese. It is a rough screening tool only — it cannot tell muscle from fat, so a muscular person can score high while being lean. Ask me "my progress" and I will show your actual BMI.',
  },
  {
    keys: ['beginner', 'just started', 'new to gym', 'start working out', 'first time'],
    reply: () =>
      'Beginner routine (3 days/week, full body):\n• Squat or leg press — 3×8–10\n• Bench press or push-up — 3×8–10\n• Lat pulldown or row — 3×10\n• Plank — 3×30 sec\nRest a day between sessions, add a little weight or a rep each week, and warm up 5–10 min first. Keep it simple for the first 6–8 weeks.',
  },
  {
    keys: ['intermediate'],
    reply: () =>
      'Intermediate routine (4 days/week, upper/lower split):\n• Day 1 Upper: bench, row, overhead press, curl — 4×6–10\n• Day 2 Lower: squat, Romanian deadlift, leg press, calf raise — 4×6–10\n• Day 3 Upper (variation): incline press, pull-up/lat pulldown, lateral raise\n• Day 4 Lower: deadlift, front squat or split squat, hamstring curl\nAim to beat last week on one lift each session.',
  },
  {
    keys: ['advanced'],
    reply: () =>
      'Advanced routine (5–6 days/week, push/pull/legs):\n• Push: bench, overhead press, dips, triceps\n• Pull: deadlift, pull-up, barbell row, biceps\n• Legs: squat, leg press, Romanian deadlift, calves\nWork in the 4–12 rep range, track every set, and plan a lighter (deload) week every 4–6 weeks. Sleep and food matter as much as the program at this stage.',
  },
  {
    keys: ['workout routine', 'workout plan', 'training plan', 'exercise plan', 'routine', 'workout'],
    reply: () =>
      'Pick a level and I can detail it — try "beginner routine", "intermediate routine" or "advanced routine". As a rule of thumb: train each muscle 2× per week, 10–20 sets per muscle per week, and progress a little each week.',
  },
  {
    keys: ['muscle gain', 'gain muscle', 'build muscle', 'bulk', 'gain weight'],
    reply: () =>
      'Muscle gain basics:\n• Eat slightly above maintenance (~200–300 kcal surplus) with ~1.6–2 g protein per kg bodyweight daily.\n• Train each muscle 2× per week, mostly 6–12 reps, close to failure.\n• Veg protein: paneer, dal, chickpeas, soya chunks, curd, milk. Non-veg: eggs, chicken, fish.\n• Sleep 7–9 hours — muscle is built between sessions, not during them.',
  },
  {
    keys: ['weight loss', 'lose weight', 'fat loss', 'lose fat', 'slim', 'belly fat'],
    reply: () =>
      'Weight loss basics:\n• A modest calorie deficit (~300–500 kcal/day) beats crash diets; aim for 0.5 kg/week.\n• Keep protein high (~1.6–2 g/kg) and lift weights 3–4× a week so you lose fat, not muscle.\n• Add 7,000–10,000 steps a day and 2–3 short cardio sessions.\n• Sleep and consistency matter more than any single food. Spot-reducing belly fat is not possible — overall fat loss shrinks it.',
  },
  {
    keys: ['diet', 'meal plan', 'what to eat', 'nutrition', 'food', 'veg', 'non-veg', 'non veg', 'protein'],
    reply: () =>
      'Simple diet framework:\n• Protein at every meal (~1.6–2 g/kg/day): veg — dal, paneer, soya, curd, milk; non-veg — eggs, chicken, fish.\n• Carbs around training: rice, roti, oats, potatoes.\n• Fats: nuts, seeds, ghee/oil in moderation. Plenty of vegetables and 2–3 litres of water.\n• Muscle gain: add 200–300 kcal. Weight loss: cut 300–500 kcal. Tell me your goal ("muscle gain" or "weight loss") for specifics.',
  },
  {
    keys: ['squat'],
    reply: () =>
      'Squat: feet shoulder-width, toes slightly out, chest up. Sit hips back and down until thighs are about parallel, knees tracking over toes, then drive up through your whole foot. Keep your heels down and your lower back neutral. Start with bodyweight or goblet squats before a barbell.',
  },
  {
    keys: ['deadlift'],
    reply: () =>
      'Deadlift: bar over mid-foot, shins close, grip just outside knees. Push the floor away, keep the bar against your legs, chest up and back flat. Lock out by squeezing your glutes — do not lean back. Lower under control. Learn it with light weight first; a rounded back is the main injury risk.',
  },
  {
    keys: ['bench press', 'bench'],
    reply: () =>
      'Bench press: eyes under the bar, shoulder blades squeezed together, feet flat. Lower the bar to mid-chest with control, elbows about 45° from your body, then press up. Keep your wrists straight and never bounce the bar off your chest. Use a spotter when going heavy.',
  },
  {
    keys: ['plank'],
    reply: () =>
      'Plank: forearms on the floor, elbows under shoulders, body in one straight line from head to heels. Brace your core and glutes, do not let hips sag or pike up, and breathe normally. Aim for 3×30–60 seconds with good form rather than one long sagging hold.',
  },
  {
    keys: ['push-up', 'pushup', 'push up'],
    reply: () =>
      'Push-up: hands under shoulders, body straight from head to heels. Lower your chest to just above the floor, elbows ~45° from your body, then push up. If full push-ups are hard, start from your knees or with hands on a bench and progress to the floor.',
  },
  {
    keys: ['schedule', 'weekly', 'how many days', 'how often', 'split'],
    reply: () =>
      'Weekly schedule by goal:\n• General fitness: 3 full-body days + 2 walks/cardio.\n• Muscle gain: 4 days upper/lower, or 5–6 days push/pull/legs.\n• Weight loss: 3–4 lifting days + 2–3 cardio sessions + daily steps.\nRest at least 1 full day a week and keep sessions to 45–75 minutes.',
  },
  {
    keys: ['cardio', 'running', 'treadmill', 'cycling'],
    reply: () =>
      'Cardio: 150 min moderate (brisk walk, cycling) or 75 min vigorous (running) per week is a good target. For fat loss, low-intensity walking after meals works well; for fitness, add 1–2 interval sessions. Keep lifting first if you do both in one session.',
  },
  {
    keys: ['sleep', 'recovery', 'rest', 'sore', 'pain'],
    reply: () =>
      'Recovery: aim for 7–9 hours of sleep, rest a muscle group 48 hours before training it hard again, and stay hydrated. Mild soreness for 1–2 days after a new workout is normal; sharp joint pain or pain that lasts over a week is a reason to stop that exercise and see a doctor or physio.',
  },
  {
    keys: ['hello', 'hi', 'hey', 'namaste'],
    reply: (p, name) =>
      `Hi${name ? ` ${name}` : ''}! I can help with workout routines, diet ideas, exercise technique, BMI and your own progress. Try asking "beginner routine", "diet for muscle gain", "how to squat", or "my progress".`,
  },
];

const SUGGESTIONS = [
  'Beginner routine',
  'My progress',
  'Diet for muscle gain',
  'How to squat',
  'Weekly schedule for weight loss',
  'What is BMI?',
];

function findReply(text, progress, name) {
  const q = text.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const rule of RULES) {
    let score = 0;
    for (const key of rule.keys) {
      if (q.includes(key)) score += key.length; // longer (more specific) matches win
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule;
    }
  }
  if (best) return best.reply(progress, name);
  return 'I can help with workout routines (beginner / intermediate / advanced), diet ideas (veg / non-veg, muscle gain, weight loss), exercise technique (squat, deadlift, bench press, plank, push-up), BMI, and your own progress. Try one of the suggestions below.';
}

export default function Assistant() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hi${user?.fullName ? ` ${user.fullName.split(' ')[0]}` : ''}! I am your GymLane fitness assistant. Ask me about workout routines, diet, exercise technique, BMI, or your own progress.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [progress, setProgress] = useState(null);
  const [progressError, setProgressError] = useState(false);
  const [progressLoading, setProgressLoading] = useState(true);
  const bottomRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data } = await api.get('/progress/summary');
        if (!cancelled) setProgress(data);
      } catch {
        if (!cancelled) setProgressError(true);
      } finally {
        if (!cancelled) setProgressLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function send(text) {
    const q = (text ?? input).trim();
    if (!q) return;
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setInput('');
    // Small delay so the reply feels conversational, not instant.
    setTimeout(() => {
      const reply = findReply(q, progress, user?.fullName?.split(' ')[0]);
      setMessages((m) => [...m, { role: 'assistant', text: reply }]);
    }, 350);
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <PageHeader
        title="AI Fitness Assistant"
        subtitle="A local fitness helper — answers come from a built-in knowledge base, no data leaves the app."
      />
      <p className="-mt-3 text-sm text-gray-400">
        {progressLoading
          ? 'Loading your progress…'
          : progressError
            ? 'Could not load your progress — progress answers will be general.'
            : progress?.latest
              ? <>Your latest BMI: <b className="text-neon-soft">{progress.latest.bmi ?? '—'}</b> ({progress.bmiCategory ?? '—'}).</>
              : 'No progress entries yet — log one to get personalised answers.'}
      </p>

      <Card className="flex h-[70vh] flex-col overflow-hidden p-0">
        <div className="flex items-center gap-3 border-b border-gray-800 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-neon text-base font-black text-black shadow-[0_0_16px_rgba(57,255,20,0.35)]">G</span>
          <div>
            <div className="text-sm font-semibold">GymLane Assistant</div>
            <div className="text-xs text-emerald-400">Online · replies instantly</div>
          </div>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'rounded-br-sm bg-neon text-black'
                    : 'rounded-bl-sm bg-gray-800 text-gray-100'
                }`}
              >
                {msg.text}
                {msg.role === 'assistant' && (
                  <p className="mt-2 border-t border-gray-700 pt-2 text-[11px] leading-snug text-gray-400">
                    {DISCLAIMER}
                  </p>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-gray-800 p-3">
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-full border border-gray-700 bg-gray-800 px-3 py-1 text-xs text-gray-200 hover:border-neon hover:text-neon-light"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex gap-2"
          >
            <input
              className={inputCls}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about workouts, diet, exercises, BMI, or your progress…"
              aria-label="Ask the fitness assistant"
            />
            <Button type="submit" disabled={!input.trim()}>
              Send
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
