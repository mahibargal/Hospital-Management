import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { Modal } from '../ui/StatCard';
import { appointmentsAPI } from '../../services/api';

const WARNINGS = {
  none: {
    title: 'Cancel Appointment',
    banner: null,
    bullets: [
      'Your queue position will be released immediately.',
      'Frequent cancellations may limit future bookings.',
    ],
  },
  moderate: {
    title: 'Cancel Appointment — Please Read',
    banner: 'You have cancelled an appointment recently. Repeated cancellations affect other patients waiting for slots.',
    bullets: [
      'This will count toward your monthly cancellation limit (3 per 30 days).',
      'You may need to wait longer for the next available slot.',
      'A clear reason is required before we can process this cancellation.',
    ],
  },
  severe: {
    title: 'Final Cancellation Warning',
    banner: 'You are close to the cancellation limit. One more cancellation this month may require you to contact reception to book again.',
    bullets: [
      'Only 1 cancellation remaining in the next 30 days.',
      'Misuse of booking slots delays care for other patients.',
      'You must confirm below that you understand this policy.',
    ],
  },
};

export default function CancelAppointmentModal({ appointment, isOpen, onClose, onCancelled }) {
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setReason('');
      setConfirmed(false);
      setStats(null);
      return;
    }
    appointmentsAPI.cancellationStats()
      .then(({ data }) => setStats(data.data))
      .catch(() => setStats(null));
  }, [isOpen]);

  if (!appointment) return null;

  const level = stats?.warningLevel || 'none';
  const config = WARNINGS[level] || WARNINGS.none;
  const atLimit = stats && !stats.canCancel;
  const needsConfirm = level === 'severe';
  const canSubmit = !atLimit
    && reason.trim().length >= 10
    && (!needsConfirm || confirmed);

  const handleCancel = async () => {
    if (!canSubmit) return;
    setLoading(true);
    try {
      await appointmentsAPI.cancel(appointment.id, reason.trim(), needsConfirm ? confirmed : undefined);
      toast.success('Appointment cancelled');
      onCancelled?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel appointment');
    } finally {
      setLoading(false);
    }
  };

  const dateStr = appointment.appointment_date || appointment.appointmentDate;
  const timeStr = appointment.appointment_time?.substring?.(0, 5) || appointment.appointmentTime?.substring?.(0, 5);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={config.title}>
      <div className="space-y-4">
        <div className="text-sm text-slate-600 dark:text-slate-400">
          <p>
            Cancel appointment with{' '}
            <strong>
              Dr. {appointment.doctor_first || appointment.doctorFirst} {appointment.doctor_last || appointment.doctorLast}
            </strong>
          </p>
          {dateStr && (
            <p className="mt-1 text-slate-500">
              {format(new Date(dateStr), 'EEEE, MMM d, yyyy')}
              {timeStr ? ` at ${timeStr}` : ''}
            </p>
          )}
        </div>

        {stats && (
          <p className="text-xs text-slate-500">
            Cancellations this month: {stats.cancellationsLast30Days} / {stats.maxAllowed}
            {stats.remaining > 0 && ` (${stats.remaining} remaining)`}
          </p>
        )}

        {atLimit && (
          <div className="flex gap-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-sm">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p>
              You have reached the cancellation limit for this month. Please contact the hospital reception if you need help changing your appointment.
            </p>
          </div>
        )}

        {config.banner && !atLimit && (
          <div className="flex gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-100 text-sm">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p>{config.banner}</p>
          </div>
        )}

        {!atLimit && (
          <>
            <ul className="text-sm text-slate-500 space-y-1 list-disc list-inside">
              {config.bullets.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>

            <div>
              <label className="block text-sm font-medium mb-1.5">
                Reason for cancellation <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input-field h-24"
                placeholder="Please tell us why you need to cancel (min 10 characters)"
                required
              />
              <p className="text-xs text-slate-400 mt-1">{reason.trim().length}/10 characters minimum</p>
            </div>

            {needsConfirm && (
              <label className="flex items-start gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 rounded"
                />
                <span>
                  I understand that frequent cancellations may restrict my ability to book online, and I confirm I want to cancel this appointment.
                </span>
              </label>
            )}
          </>
        )}

        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="btn-outline flex-1">Keep Appointment</button>
          {!atLimit && (
            <button
              onClick={handleCancel}
              disabled={loading || !canSubmit}
              className="bg-rose-500 hover:bg-rose-600 disabled:opacity-50 disabled:cursor-not-allowed text-white flex-1 py-2.5 rounded-xl font-medium"
            >
              {loading ? 'Cancelling...' : 'Cancel Appointment'}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
