// Shared UI primitives — FitManager Pro design system.
// Card (dark glass), StatCard (icon + sparkline + delta), Badge, Button,
// Spinner, Empty, Field, Avatar, Sparkline, Donut, ProgressRing, PageHeader.
export function Card({ children, className = '' }) {
  return (
    <div className={`glass p-5 ${className}`}>
      {children}
    </div>
  );
}

/* Tiny SVG sparkline — points are numbers, rendered as a neon polyline. */
export function Sparkline({ points = [], color = '#39ff14', width = 96, height = 32 }) {
  if (!points || points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const stepX = width / (points.length - 1);
  const xy = points.map((p, i) => `${(i * stepX).toFixed(1)},${(height - 3 - ((p - min) / span) * (height - 6)).toFixed(1)}`);
  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden="true">
      <polyline points={xy.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xy[xy.length - 1].split(',')[0]} cy={xy[xy.length - 1].split(',')[1]} r="3" fill={color} />
    </svg>
  );
}

export function StatCard({ label, value, sub, accent = 'text-neon-soft', icon, spark, delta, deltaUp }) {
  return (
    <Card className="glass-hover">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {icon && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neon/15 text-lg">{icon}</span>}
            <span className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</span>
          </div>
          <div className={`mt-2 text-3xl font-extrabold tracking-tight ${accent}`}>{value}</div>
          {delta && (
            <div className={`mt-1 text-xs font-semibold ${deltaUp ? 'text-emerald-400' : 'text-red-400'}`}>
              {deltaUp ? '↑' : '↓'} {delta}
            </div>
          )}
          {sub && <div className="mt-0.5 text-xs text-gray-400">{sub}</div>}
        </div>
        {spark && <Sparkline points={spark} />}
      </div>
    </Card>
  );
}

/* SVG donut — value is 0..100, label shown in the centre. */
export function Donut({ value = 0, size = 150, stroke = 16, color = '#39ff14', track = '#1f2937', centerTop, centerBottom }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <svg width={size} height={size} className="shrink-0" role="img" aria-label={`${value}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="47%" textAnchor="middle" fill="#f5f5f5" fontSize="26" fontWeight="800">{centerTop ?? `${Math.round(value)}%`}</text>
      {centerBottom && <text x="50%" y="62%" textAnchor="middle" fill="#9ca3af" fontSize="11">{centerBottom}</text>}
    </svg>
  );
}

/* SVG progress ring — same geometry as Donut, smaller, with a label underneath. */
export function ProgressRing({ value = 0, size = 110, stroke = 11, color = '#39ff14', label }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Donut value={value} size={size} stroke={stroke} color={color} centerTop={`${Math.round(value)}%`} centerBottom={label} />
    </div>
  );
}

/* Coloured initials avatar. */
export function Avatar({ name = '?', size = 'h-9 w-9 text-sm' }) {
  const initials = (name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-neon/20 font-bold text-neon-soft ring-1 ring-neon/40 ${size}`}>
      {initials}
    </span>
  );
}

/* Page header — title, subtitle, right-side actions. */
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-gray-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'gray' }) {
  const tones = {
    gray: 'bg-gray-800 text-gray-200',
    green: 'bg-emerald-900/60 text-emerald-300',
    red: 'bg-red-900/60 text-red-300',
    amber: 'bg-amber-900/60 text-amber-300',
    blue: 'bg-blue-900/60 text-blue-300',
    orange: 'bg-neon/15 text-neon-soft',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone] || tones.gray}`}>
      {children}
    </span>
  );
}

export function Button({ children, onClick, type = 'button', variant = 'primary', disabled, className = '' }) {
  const variants = {
    primary: 'bg-neon hover:bg-neon-soft text-black shadow-[0_0_18px_rgba(57,255,20,0.35)]',
    secondary: 'bg-gray-800 hover:bg-gray-700 text-gray-100 border border-gray-700',
    danger: 'bg-red-600 hover:bg-red-500 text-white',
    ghost: 'bg-transparent hover:bg-gray-800 text-gray-200',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-gray-400">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-600 border-t-neon" />
      {label}
    </div>
  );
}

export function Empty({ message = 'No records found.' }) {
  return <div className="flex min-h-[140px] flex-col items-center justify-center py-12 text-center text-sm text-gray-400">{message}</div>;
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:border-neon focus:outline-none focus:ring-1 focus:ring-neon/50';

/* Consistent dark table wrapper. */
export function Table({ headers, children }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-800 text-xs uppercase tracking-wide text-gray-400">
            {headers.map((h) => (
              <th key={h} className="py-2 pr-3 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function formatINR(n) {
  const v = Number(n || 0);
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
