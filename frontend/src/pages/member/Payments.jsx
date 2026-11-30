// Member payments + invoices with PDF download.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Spinner, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const tone = (s) => ({ PAID: 'green', COMPLETED: 'green', SUCCESS: 'green', PENDING: 'amber', FAILED: 'red', REFUNDED: 'gray', VOID: 'gray' }[s] || 'gray');

export default function MemberPayments() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [downloading, setDownloading] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [p, i] = await Promise.all([api.get('/payments/mine'), api.get('/invoices')]);
        setPayments(list(p.data));
        setInvoices(list(i.data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const downloadPdf = async (inv) => {
    setDownloading(inv.id);
    setMsg('');
    try {
      const res = await api.get(`/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber || `invoice-${inv.id}`}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setMsg(`Could not download invoice: ${errMsg(e)}`);
    } finally {
      setDownloading(null);
    }
  };

  if (loading) return <Spinner label="Loading payments…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payments & Invoices</h1>
      {msg && <p className="text-sm text-red-400">{msg}</p>}

      <Card>
        <h2 className="text-lg font-semibold">Payment history</h2>
        {payments.length === 0 ? <Empty message="No payments yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Date</th><th>Amount</th><th>Method</th><th>Status</th><th>Transaction ref</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-gray-800/60">
                    <td className="py-2">{formatDate(p.createdAt)}</td>
                    <td className="font-medium">{formatINR(p.amount)}</td>
                    <td>{p.method || '—'}</td>
                    <td><Badge tone={tone(p.status)}>{p.status || '—'}</Badge></td>
                    <td className="font-mono text-xs">{p.transactionRef || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Invoices</h2>
        {invoices.length === 0 ? <Empty message="No invoices yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Invoice</th><th>Date</th><th>Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-gray-800/60">
                    <td className="py-2 font-mono">{inv.invoiceNumber || `#${inv.id}`}</td>
                    <td>{formatDate(inv.createdAt || inv.issuedAt)}</td>
                    <td className="font-medium">{formatINR(inv.totalAmount ?? inv.amount)}</td>
                    <td><Badge tone={tone(inv.status)}>{inv.status || '—'}</Badge></td>
                    <td className="text-right">
                      <Button variant="secondary" disabled={downloading === inv.id} onClick={() => downloadPdf(inv)}>
                        {downloading === inv.id ? 'Downloading…' : 'Download PDF'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
