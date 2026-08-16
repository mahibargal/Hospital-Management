import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CreditCard, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/StatCard';
import { billingAPI } from '../../services/api';

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'online', label: 'Online transfer' },
  { value: 'insurance', label: 'Insurance' },
];

export default function CollectPaymentModal({
  isOpen,
  onClose,
  patientId,
  appointmentId,
  patientName,
  role = 'doctor',
  onCollected,
}) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bill, setBill] = useState(null);
  const [step, setStep] = useState('form');
  const [form, setForm] = useState({ amount: '', paymentMethod: 'cash', transactionId: '', notes: '' });

  useEffect(() => {
    if (!isOpen || !patientId) {
      setBill(null);
      setStep('form');
      return;
    }
    setLoading(true);
    setStep('form');
    billingAPI.patientBill(patientId, appointmentId, role)
      .then(({ data }) => {
        setBill(data.data);
        const remaining = data.data?.remaining;
        const suggested = data.data?.suggestedFee ?? '';
        const defaultAmount = remaining != null && remaining > 0
          ? String(Math.round(remaining))
          : (suggested !== '' ? String(suggested) : '');
        setForm({
          amount: defaultAmount,
          paymentMethod: 'cash',
          transactionId: '',
          notes: '',
        });
      })
      .catch(() => {
        toast.error('Could not load bill details');
        setBill(null);
      })
      .finally(() => setLoading(false));
  }, [isOpen, patientId, appointmentId, role]);

  const submitPayment = async () => {
    const amount = parseFloat(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        patientId,
        appointmentId: appointmentId || undefined,
        amount,
        paymentMethod: form.paymentMethod,
        transactionId: form.transactionId.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };

      await billingAPI.collectForPatient(payload, role);

      toast.success('Payment collected');
      onCollected?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Payment failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amount = parseFloat(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid amount');
      return;
    }

    const hasPriorPayments = (bill?.paymentCount || 0) > 0;
    if (hasPriorPayments) {
      setStep('confirm');
      return;
    }

    await submitPayment();
  };

  const invoice = bill?.invoice;
  const isFullyPaid = bill?.isFullyPaid === true;
  const canCollect = bill?.canCollect !== false;
  const paidSummary = bill?.paidInvoice;
  const totalPaid = bill?.totalPaid || 0;
  const remaining = bill?.remaining ?? (invoice ? Math.max(0, parseFloat(invoice.total_amount) - totalPaid) : null);
  const newAmount = parseFloat(form.amount) || 0;
  const projectedTotal = totalPaid + newAmount;

  const handleClose = () => {
    setStep('form');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={step === 'confirm' ? 'Confirm additional payment' : 'Collect Payment'}>
      {loading ? (
        <div className="h-32 animate-pulse bg-slate-100 dark:bg-slate-800 rounded-xl" />
      ) : step === 'confirm' ? (
        <div className="space-y-4">
          <div className="flex gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-amber-900 dark:text-amber-100">This invoice already has payment recorded</p>
              <p className="text-amber-800/90 dark:text-amber-200/90 mt-1">
                Please confirm you want to add another payment entry for this visit.
              </p>
            </div>
          </div>

          <div className="text-sm bg-slate-50 dark:bg-slate-800 rounded-xl p-4 space-y-2">
            <p>Patient: <strong>{patientName || `${bill?.patient?.first_name || ''} ${bill?.patient?.last_name || ''}`.trim()}</strong></p>
            {invoice && <p>Invoice: {invoice.invoice_number}</p>}
            <p>Already received: <strong>₹{totalPaid.toFixed(0)}</strong></p>
            <p>Additional amount now: <strong>₹{newAmount.toFixed(0)}</strong> ({METHODS.find((m) => m.value === form.paymentMethod)?.label || form.paymentMethod})</p>
            <p>Total after this payment: <strong>₹{projectedTotal.toFixed(0)}</strong></p>
            {remaining != null && remaining > 0 && newAmount < remaining && (
              <p className="text-amber-600">Balance remaining after this: ₹{(remaining - newAmount).toFixed(0)}</p>
            )}
            {invoice && projectedTotal >= parseFloat(invoice.total_amount) - 0.01 && (
              <p className="text-secondary-600">Invoice will be marked as fully paid.</p>
            )}
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={() => setStep('form')} className="btn-outline flex-1" disabled={submitting}>
              Go back
            </button>
            <button type="button" onClick={submitPayment} disabled={submitting} className="btn-primary flex-1">
              {submitting ? 'Saving...' : 'Yes, record payment'}
            </button>
          </div>
        </div>
      ) : isFullyPaid || !canCollect ? (
        <div className="space-y-3 text-sm">
          <p className="text-secondary-600">
            This visit is already fully paid
            {paidSummary ? ` (₹${paidSummary.total_amount} · ${paidSummary.invoice_number})` : totalPaid > 0 ? ` (₹${totalPaid.toFixed(0)} received)` : ''}.
          </p>
          {bill?.paymentCount > 0 && bill?.payments?.length > 0 && (
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 space-y-1">
              <p className="font-medium text-slate-700 dark:text-slate-200">Payment history</p>
              {bill.payments.map((p, i) => (
                <p key={i} className="text-slate-500">₹{parseFloat(p.amount).toFixed(0)} · {p.payment_method}</p>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <CreditCard className="w-4 h-4" />
            <span>
              Patient: <strong>{patientName || `${bill?.patient?.first_name || ''} ${bill?.patient?.last_name || ''}`.trim()}</strong>
            </span>
          </div>

          {invoice && (
            <div className="text-sm bg-slate-50 dark:bg-slate-800 rounded-xl p-3 space-y-1">
              <p>Invoice: {invoice.invoice_number}</p>
              <p>Standard consultation fee: ₹{bill?.suggestedFee ?? invoice.subtotal ?? invoice.total_amount}</p>
              {totalPaid > 0 && (
                <p className="text-amber-600">
                  Partial payment received: ₹{totalPaid.toFixed(0)}
                  {remaining != null ? ` · Balance due: ₹${remaining.toFixed(0)}` : ''}
                </p>
              )}
              {bill?.autoCalculatedDue != null && bill.loyaltyDiscountPercent > 0 && (
                <p className="text-amber-600">
                  Repeat visitor ({bill.visitCount ?? bill.patient?.visit_count ?? 0} visits) — system discount {bill.loyaltyDiscountPercent}% would be ₹{bill.autoCalculatedDue}
                </p>
              )}
              {invoice.status === 'partial' && totalPaid <= 0 && (
                <p className="text-amber-600">Partial payment — balance may remain</p>
              )}
            </div>
          )}

          {!invoice && bill?.loyaltyDiscountPercent > 0 && (
            <div className="text-xs bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded-xl p-3">
              Repeat visitor ({bill.visitCount ?? bill.patient?.visit_count ?? 0} visits) — loyalty discount {bill.loyaltyDiscountPercent}% would make ₹{bill.autoCalculatedDue}. Enter the amount you actually receive.
            </div>
          )}

          {!invoice && !bill?.loyaltyDiscountPercent && (
            <p className="text-xs text-slate-500">
              No invoice yet — an invoice will be created for the amount you enter.
            </p>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5">Amount received (₹)</label>
            <input
              type="number"
              min="1"
              step="1"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="input-field"
              placeholder={remaining != null && remaining > 0 ? `Balance ₹${remaining.toFixed(0)}` : `Suggested ₹${bill?.suggestedFee || ''}`}
            />
            <p className="text-xs text-slate-400 mt-1">Enter the amount actually received — not limited to loyalty or standard fee</p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Payment method</label>
            <select
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              className="input-field"
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Reference / transaction ID (optional)</label>
            <input
              value={form.transactionId}
              onChange={(e) => setForm({ ...form, transactionId: e.target.value })}
              className="input-field"
              placeholder="UPI ref, receipt no..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Notes (optional)</label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
              placeholder="Discount at desk, package rate..."
            />
          </div>

          <button type="submit" disabled={submitting || isFullyPaid} className="btn-primary w-full">
            {submitting ? 'Saving...' : (bill?.paymentCount > 0) ? 'Review & confirm payment' : 'Confirm payment received'}
          </button>
        </form>
      )}
    </Modal>
  );
}
