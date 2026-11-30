// Reception check-in / check-out — camera QR scanner + today's attendance.
// Scans a member QR (JSON {"t": "..."} or bare token) and posts it to the
// attendance endpoints. Mode toggle switches between check-in and check-out.
import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import QrScanner from '../../components/QrScanner';
import { Badge, Button, Card, Empty, Field, PageHeader, Spinner, formatDate, inputCls } from '../../components/ui';

function timeOf(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function Checkin() {
  const [mode, setMode] = useState('check-in'); // 'check-in' | 'check-out'
  const [result, setResult] = useState(null); // last successful scan result
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanKey, setScanKey] = useState(0); // bump to restart the scanner
  const [today, setToday] = useState([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [todayLoading, setTodayLoading] = useState(true);
  const [todayError, setTodayError] = useState('');
  // Phase 9 manual token entry (camera scanner above is the Phase 10 UI,
  // kept here since it already exists; manual entry works without a camera).
  const [manualToken, setManualToken] = useState('');
  // Check-in by Membership ID — the primary method on the live HTTP site,
  // where browsers block camera access so the QR scanner cannot start.
  const [membershipId, setMembershipId] = useState('');
  // Timer for the auto-reset after a successful check-in/out — cleared when
  // the user resets manually, switches mode, or leaves the page, so a stray
  // reset never fires afterwards.
  const resetTimerRef = useRef(null);
  useEffect(() => () => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, []);

  function clearResetTimer() {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }

  const loadToday = useCallback(async () => {
    setTodayLoading(true);
    setTodayError('');
    try {
      const { data } = await api.get('/attendance/today', { params: { limit: 50 } });
      setToday(Array.isArray(data.items) ? data.items : []);
      setTodayTotal(data.total ?? data.items?.length ?? 0);
    } catch (err) {
      setTodayError(err.response?.data?.error || 'Could not load today\'s attendance.');
    } finally {
      setTodayLoading(false);
    }
  }, []);

  useEffect(() => {
    loadToday();
  }, [loadToday]);

  // modeOverride lets callers pass the mode explicitly. The manual buttons
  // used to call setMode() then handleScan() in the same tick, but setMode
  // is async, so handleScan read the STALE mode and posted to the wrong
  // endpoint (e.g. manual "Check-in" while in check-out mode posted to
  // /attendance/check-out). The camera path passes no override and uses the
  // current mode state (the scanner remounts on every mode switch).
  async function handleScan(token, modeOverride) {
    const effectiveMode = modeOverride || mode;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const endpoint = effectiveMode === 'check-in' ? '/attendance/check-in' : '/attendance/check-out';
      const { data } = await api.post(endpoint, { token });
      setResult({ ...data, mode: effectiveMode });
      loadToday();
      // Auto-reset for the next member: show the success card briefly, then
      // return to the scanner automatically so the next member can be
      // checked in right away without an extra click.
      clearResetTimer();
      resetTimerRef.current = setTimeout(() => {
        resetTimerRef.current = null;
        scanAgain();
      }, 2000);
    } catch (err) {
      setError(err.response?.data?.error || `Check-${effectiveMode === 'check-in' ? 'in' : 'out'} failed. Please try again.`);
    } finally {
      setBusy(false);
    }
  }

  // Reset to the scanner for the next member — used by the manual button
  // and by the auto-reset timer after a successful check-in/out.
  function scanAgain() {
    clearResetTimer();
    setResult(null);
    setError('');
    setMembershipId('');
    setManualToken('');
    setScanKey((k) => k + 1);
  }

  function switchMode(next) {
    if (next === mode) return;
    clearResetTimer();
    setMode(next);
    setResult(null);
    setError('');
    setScanKey((k) => k + 1);
  }

  return (
    <div>
      <PageHeader title="Check-in / Check-out" subtitle="Check in a member by Membership ID, or scan their QR code with the camera." />

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-4">
            <Field label="Check-in by Membership ID">
              <input
                className={`${inputCls} font-mono`}
                value={membershipId}
                onChange={(e) => setMembershipId(e.target.value.toUpperCase())}
                placeholder="e.g. GYM-2026-0005"
              />
            </Field>
            <p className="mt-1.5 text-xs text-gray-500">
              Type the Membership ID from the member&apos;s card (e.g. GYM-2026-0005). No camera needed.
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                disabled={busy || !membershipId.trim()}
                onClick={async () => { const v = membershipId.trim().toUpperCase(); setMembershipId(''); await handleScan(v, 'check-in'); }}
                className="flex-1"
              >
                ✓ Check-in
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !membershipId.trim()}
                onClick={async () => { const v = membershipId.trim().toUpperCase(); setMembershipId(''); await handleScan(v, 'check-out'); }}
                className="flex-1"
              >
                Check-out
              </Button>
            </div>
          </div>

          <div className="mb-4 flex gap-2">
            <Button
              variant={mode === 'check-in' ? 'primary' : 'secondary'}
              onClick={() => switchMode('check-in')}
              className="flex-1"
            >
              Check-in
            </Button>
            <Button
              variant={mode === 'check-out' ? 'primary' : 'secondary'}
              onClick={() => switchMode('check-out')}
              className="flex-1"
            >
              Check-out
            </Button>
          </div>

          {busy ? (
            <Spinner label={mode === 'check-in' ? 'Checking in…' : 'Checking out…'} />
          ) : result ? (
            <div className="rounded-xl border border-emerald-800 bg-emerald-900/30 p-4">
              <Badge tone="green">{result.mode === 'check-in' ? 'Checked in' : 'Checked out'}</Badge>
              <p className="mt-3 text-lg font-semibold text-gray-100">{result.memberName}</p>
              <p className="text-sm text-gray-300">Membership ID: {result.membershipId}</p>
              <p className="mt-1 text-sm text-gray-400">
                Check-in: {timeOf(result.checkInAt)}
                {result.checkOutAt ? ` · Check-out: ${timeOf(result.checkOutAt)}` : ''}
              </p>
              <Button variant="secondary" onClick={scanAgain} className="mt-4">
                Scan next member
              </Button>
              <p className="mt-2 text-xs text-gray-500">Ready for the next member automatically in a moment.</p>
            </div>
          ) : (
            <QrScanner key={scanKey} onScan={handleScan} onError={setError} />
          )}

          {error && !result && (
            <div className="mt-4 rounded-lg border border-red-800 bg-red-900/30 px-4 py-3 text-sm text-red-200">
              {error}
              <div className="mt-3">
                <Button variant="secondary" onClick={scanAgain}>
                  Try again
                </Button>
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-gray-800 pt-4">
            <Field label="Or enter the QR token manually">
              <input
                className={`${inputCls} font-mono`}
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder='Paste QR payload, e.g. {"t": "abc123…"} or just the token'
              />
            </Field>
            <div className="mt-3 flex gap-2">
              <Button
                disabled={busy || !manualToken.trim()}
                onClick={async () => { const t = manualToken.trim(); setManualToken(''); await handleScan(t, 'check-in'); }}
                className="flex-1"
              >
                ✓ Check-in
              </Button>
              <Button
                variant="secondary"
                disabled={busy || !manualToken.trim()}
                onClick={async () => { const t = manualToken.trim(); setManualToken(''); await handleScan(t, 'check-out'); }}
                className="flex-1"
              >
                Check-out
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Today&apos;s attendance</h2>
            <Badge tone="orange">
              {todayTotal} {todayTotal === 1 ? 'member' : 'members'}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-gray-500">{formatDate(new Date().toISOString())}</p>

          <div className="flex-1">
            {todayLoading ? (
              <Spinner label="Loading today's attendance…" />
            ) : todayError ? (
              <div className="mt-4 rounded-lg border border-red-800 bg-red-900/30 px-4 py-3 text-sm text-red-200">
                {todayError}
              </div>
            ) : today.length === 0 ? (
              <Empty message="No check-ins yet today." />
            ) : (
              <ul className="mt-3 divide-y divide-gray-800">
                {today.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-100">{row.memberName || '—'}</p>
                      <p className="text-xs text-gray-500">{row.membershipId || ''}</p>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="text-gray-300">In {timeOf(row.checkInAt)}</p>
                      <p className={row.checkOutAt ? 'text-gray-300' : 'text-amber-400'}>
                        {row.checkOutAt ? `Out ${timeOf(row.checkOutAt)}` : 'Still in gym'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Button variant="ghost" onClick={loadToday} className="mt-3 self-start px-0 text-neon-soft hover:bg-transparent hover:text-neon-light">
            Refresh list
          </Button>
        </Card>
      </div>
    </div>
  );
}
