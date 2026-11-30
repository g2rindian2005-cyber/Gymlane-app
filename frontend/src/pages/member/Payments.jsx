// Member payments + invoices with PDF download — FitManager Pro style.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, PageHeader, Spinner, StatCard, Table, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const tone = (s) => ({ PAID: 'green', COMPLETED: 'green', SUCCESS: 'green', PENDING: 'amber', FAILED: 'red', REFUNDED: 'gray', VOID: 'gray' }[s] || 'gray');
const isPaid = (s) => ['PAID', 'COMPLETED', 'SUCCESS'].includes(s);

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

  // Summary figures derived from the real payment list (no sample data).
  const totalPaid = payments.filter((p) => isPaid(p.status)).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const pendingCount = payments.filter((p) => p.status === 'PENDING').length;

  return (
    <div className="space-y-5">
      <PageHeader title="Payments & Invoices" subtitle="Your payment history and downloadable invoices." />
      {msg && <p className="text-sm text-red-400">{msg}</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total paid" value={formatINR(totalPaid)} sub={`${payments.filter((p) => isPaid(p.status)).length} successful payment${payments.filter((p) => isPaid(p.status)).length === 1 ? '' : 's'}`} />
        <StatCard label="Payments" value={payments.length} accent="text-sky-400" sub="All time" />
        <StatCard label="Pending" value={pendingCount} accent={pendingCount > 0 ? 'text-amber-400' : 'text-emerald-400'} sub={pendingCount > 0 ? 'Awaiting confirmation' : 'Nothing pending'} />
      </div>

      <Card>
        <h2 className="text-base font-bold">Payment history</h2>
        {payments.length === 0 ? <Empty message="No payments yet." /> : (
          <Table headers={['Date', 'Amount', 'Method', 'Status', 'Transaction ref']}>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-3">{formatDate(p.createdAt)}</td>
                <td className="py-2.5 pr-3 font-semibold text-neon-soft">{formatINR(p.amount)}</td>
                <td className="py-2.5 pr-3">{p.method || '—'}</td>
                <td className="py-2.5 pr-3"><Badge tone={tone(p.status)}>{p.status || '—'}</Badge></td>
                <td className="py-2.5 font-mono text-xs">{p.transactionRef || '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-bold">Invoices</h2>
        {invoices.length === 0 ? <Empty message="No invoices yet." /> : (
          <Table headers={['Invoice', 'Date', 'Amount', 'Status', '']}>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-3 font-mono">{inv.invoiceNumber || `#${inv.id}`}</td>
                <td className="py-2.5 pr-3">{formatDate(inv.createdAt || inv.issuedAt)}</td>
                <td className="py-2.5 pr-3 font-medium">{formatINR(inv.totalAmount ?? inv.amount)}</td>
                <td className="py-2.5 pr-3"><Badge tone={tone(inv.status)}>{inv.status || '—'}</Badge></td>
                <td className="py-2.5 text-right">
                  <Button variant="secondary" disabled={downloading === inv.id} onClick={() => downloadPdf(inv)}>
                    {downloading === inv.id ? 'Downloading…' : 'Download PDF'}
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
