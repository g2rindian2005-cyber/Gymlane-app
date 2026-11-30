// Admin Invoices — table, PDF download (blob -> object URL), void.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Spinner, formatDate, formatINR } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const statusTone = { ISSUED: 'blue', PAID: 'green', VOID: 'gray' };

export default function Invoices() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);

  async function load(p = 1) {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/invoices', { params: { page: p, limit: 10 } });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || p);
      setPages(data.pages || 1);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); }, []);

  async function downloadPdf(inv) {
    setBusyId(inv.id);
    setError('');
    try {
      // The PDF endpoint streams application/pdf; fetch as a blob with the
      // JWT attached (the axios client adds it) and trigger a download.
      const res = await api.get(`/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNo || `INV-${inv.id}`}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setNotice(`Invoice ${inv.invoiceNo} downloaded.`);
    } catch (e) {
      // A blob error response may carry JSON; surface a readable message.
      let msg = errMsg(e);
      if (e?.response?.data instanceof Blob) {
        try { msg = JSON.parse(await e.response.data.text()).error || msg; } catch { /* keep msg */ }
      }
      setError(msg);
    } finally {
      setBusyId(null);
    }
  }

  async function doVoid() {
    if (!voidTarget) return;
    setBusyId(voidTarget.id);
    try {
      await api.post(`/invoices/${voidTarget.id}/void`);
      setNotice(`Invoice ${voidTarget.invoiceNo} voided.`);
      setVoidTarget(null);
      load(page);
    } catch (e) {
      setError(errMsg(e));
      setVoidTarget(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Invoices</h1>
      <p className="mt-1 text-sm text-gray-400">Invoices are generated automatically when a payment is recorded.</p>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <span className="text-sm text-gray-400">{total} invoice{total === 1 ? '' : 's'}</span>
        {loading ? <Spinner label="Loading invoices…" /> : items.length === 0 ? (
          <Empty message="No invoices yet. Invoices appear here once a payment is recorded." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Invoice No.</th>
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Tax</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Issued</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((inv) => (
                  <tr key={inv.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{inv.invoiceNo}</td>
                    <td className="py-2.5 pr-3">
                      <div>{inv.member?.user?.fullName || `Member #${inv.memberId}`}</div>
                      <div className="text-xs text-gray-400">{inv.member?.membershipId || ''}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatINR(inv.amount)}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatINR(inv.taxAmount)}</td>
                    <td className="py-2.5 pr-3 font-medium">{formatINR(inv.totalAmount)}</td>
                    <td className="py-2.5 pr-3"><Badge tone={statusTone[inv.status] || 'gray'}>{inv.status}</Badge></td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatDate(inv.issuedAt)}</td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" disabled={busyId === inv.id} onClick={() => downloadPdf(inv)}>
                          {busyId === inv.id ? 'Downloading…' : 'Download PDF'}
                        </Button>
                        {inv.status !== 'VOID' && (
                          <Button variant="danger" disabled={busyId === inv.id} onClick={() => setVoidTarget(inv)}>Void</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1)}>Next →</Button>
        </div>
      </Card>

      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setVoidTarget(null)}>
          <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-gray-900 p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">Void invoice?</h2>
            <p className="mt-3 text-sm text-gray-300">Void invoice <b>{voidTarget.invoiceNo}</b> ({formatINR(voidTarget.totalAmount)})? This marks it VOID and cannot be undone.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setVoidTarget(null)}>Cancel</Button>
              <Button variant="danger" disabled={busyId === voidTarget.id} onClick={doVoid}>{busyId === voidTarget.id ? 'Voiding…' : 'Void Invoice'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
