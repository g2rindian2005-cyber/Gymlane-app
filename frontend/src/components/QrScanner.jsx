// QR scanner — device camera via html5-qrcode, with a manual-token fallback.
// Props: { onScan(token), onError(message) }
// The QR payload is a JSON string {"t": "<opaque token>"} or a bare token;
// either way the extracted token is passed to onScan exactly once, then
// the camera is stopped. The parent can remount (change `key`) to scan again.
import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeScanner } from 'html5-qrcode';
import { Button, Field, inputCls } from './ui';

// Pull the opaque token out of a decoded QR payload.
export function extractToken(decodedText) {
  if (!decodedText || typeof decodedText !== 'string') return null;
  const text = decodedText.trim();
  if (!text) return null;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      return typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim() : null;
    } catch {
      return null;
    }
  }
  return text;
}

export default function QrScanner({ onScan, onError }) {
  const elementId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const scannerRef = useRef(null);
  const scannedRef = useRef(false);
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  onScanRef.current = onScan;
  onErrorRef.current = onError;

  const [cameraError, setCameraError] = useState(null);
  const [checking, setChecking] = useState(true);
  const [manualToken, setManualToken] = useState('');
  const [showManual, setShowManual] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let scanner = null;

    async function start() {
      // Pre-check: no camera at all (desktop without webcam, denied earlier,
      // or non-HTTPS origin) -> skip straight to the manual fallback.
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (!cameras || cameras.length === 0) {
          setCameraError('No camera found on this device. Use the manual token entry below.');
          setChecking(false);
          return;
        }
      } catch {
        if (cancelled) return;
        setCameraError(
          'Camera is not available — permission may have been denied or this page is not served over a secure connection. Use the manual token entry below.'
        );
        setChecking(false);
        onErrorRef.current?.('Camera unavailable');
        return;
      }

      if (cancelled) return;
      setChecking(false);
      scanner = new Html5QrcodeScanner(
        `qr-reader-${elementId}`,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
          showTorchButtonIfSupported: true,
          rememberLastUsedCamera: true,
        },
        false
      );
      scannerRef.current = scanner;
      scanner.render(
        (decodedText) => {
          if (scannedRef.current) return;
          const token = extractToken(decodedText);
          if (!token) {
            onErrorRef.current?.('That QR code did not contain a valid member token.');
            return;
          }
          scannedRef.current = true;
          // Stop the camera before handing the token up.
          scanner.clear().catch(() => {});
          onScanRef.current?.(token);
        },
        () => {
          // Per-frame decode failures are normal while aiming; ignore them.
        }
      );
    }

    start();

    return () => {
      cancelled = true;
      if (scanner) scanner.clear().catch(() => {});
      scannerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementId]);

  function submitManual(e) {
    e.preventDefault();
    const token = manualToken.trim();
    if (!token) return;
    if (scannedRef.current) return;
    scannedRef.current = true;
    if (scannerRef.current) scannerRef.current.clear().catch(() => {});
    onScanRef.current?.(token);
  }

  return (
    <div>
      {checking && (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-600 border-t-neon" />
          Starting camera…
        </div>
      )}

      {cameraError && (
        <div className="rounded-lg border border-amber-800 bg-amber-900/30 px-4 py-3 text-sm text-amber-200">
          {cameraError}
        </div>
      )}

      {!cameraError && (
        <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-950">
          <div id={`qr-reader-${elementId}`} className="qr-reader" />
        </div>
      )}
      <p className="mt-2 text-center text-xs text-gray-500">
        Point the camera at the member&apos;s QR code. The camera stops automatically after a successful scan.
      </p>

      <div className="mt-4">
        <Button variant="ghost" onClick={() => setShowManual((v) => !v)} className="px-0 text-neon-soft hover:bg-transparent hover:text-neon-light">
          {showManual ? 'Hide manual entry ↑' : 'No camera? Enter the token manually ↓'}
        </Button>
        {showManual && (
          <form onSubmit={submitManual} className="mt-2 flex gap-2">
            <Field label="Member QR token">
              <input
                className={inputCls}
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste the token from the member's QR code"
                autoComplete="off"
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={!manualToken.trim()}>
                Submit
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
