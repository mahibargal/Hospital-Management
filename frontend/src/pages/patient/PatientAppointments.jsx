import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import { Calendar, AlertTriangle } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import LiveQueueWidget from '../../components/queue/LiveQueueWidget';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';
import RescheduleAppointmentModal from '../../components/appointments/RescheduleAppointmentModal';
import ReviewModal from '../../components/appointments/ReviewModal';
import { appointmentsAPI } from '../../services/api';
import { parseAppointmentDate } from '../../utils/appointmentDate';
import { Badge } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';

export default function PatientAppointments() {
  const [tab, setTab] = useState('upcoming');
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelModal, setCancelModal] = useState(null);
  const [rescheduleModal, setRescheduleModal] = useState(null);
  const [reviewModal, setReviewModal] = useState(null);
  const [cancelStats, setCancelStats] = useState(null);

  const fetchAppointments = () => {
    setLoading(true);
    appointmentsAPI.my({ status: tab })
      .then(({ data }) => setAppointments(data.data))
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAppointments(); }, [tab]);

  useEffect(() => {
    if (tab === 'upcoming') {
      appointmentsAPI.cancellationStats()
        .then(({ data }) => setCancelStats(data.data))
        .catch(() => setCancelStats(null));
    }
  }, [tab]);

  const handleCancelled = () => {
    fetchAppointments();
    appointmentsAPI.cancellationStats()
      .then(({ data }) => setCancelStats(data.data))
      .catch(() => setCancelStats(null));
  };

  return (
    <DashboardLayout title="Appointments">
      <div className="space-y-6 animate-fade-in">
        {tab === 'upcoming' && (
          <div className="lg:hidden">
            <LiveQueueWidget onCancelled={handleCancelled} />
          </div>
        )}

        {tab === 'upcoming' && cancelStats && cancelStats.cancellationsLast30Days > 0 && (
          <div className={`flex gap-3 p-4 rounded-xl text-sm border ${
            cancelStats.warningLevel === 'severe'
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-100'
          }`}>
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <p>
              You have cancelled {cancelStats.cancellationsLast30Days} appointment(s) in the last 30 days.
              {cancelStats.remaining > 0
                ? ` ${cancelStats.remaining} cancellation(s) remaining before online booking may be restricted.`
                : ' Please contact reception to book new appointments.'}
            </p>
          </div>
        )}

        <div className="flex gap-2">
          {['upcoming', 'past'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl font-medium capitalize transition-all ${
                tab === t ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-20 card animate-pulse" />)}</div>
        ) : appointments.length === 0 ? (
          <EmptyState icon={Calendar} title={`No ${tab} appointments`} description="Book an appointment with a doctor to get started." />
        ) : (
          <div className="space-y-4">
            {appointments.map((appt) => (
              <div key={appt.id} className="card p-6 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex-1">
                  <h3 className="font-semibold">Dr. {appt.doctor_first} {appt.doctor_last}</h3>
                  <p className="text-sm text-primary-500">{appt.specialization}</p>
                  <p className="text-sm text-slate-500 mt-1">
                    {format(parseAppointmentDate(appt.appointment_date), 'EEEE, MMM d, yyyy')} at {appt.appointment_time?.substring(0, 5)}
                  </p>
                  {appt.queue_number && <p className="text-sm mt-1">Queue #{appt.queue_number}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={appt.status === 'completed' ? 'success' : appt.status === 'cancelled' ? 'danger' : 'info'}>
                    {appt.status}
                  </Badge>
                  {tab === 'upcoming' && !['cancelled', 'completed', 'in_progress'].includes(appt.status) && (
                    <>
                      <button
                        onClick={() => setRescheduleModal(appt)}
                        className="btn-outline text-sm"
                      >
                        Reschedule
                      </button>
                      <button
                        onClick={() => setCancelModal(appt)}
                        disabled={cancelStats && !cancelStats.canCancel}
                        className="btn-outline text-sm text-rose-500 border-rose-200 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Remove
                      </button>
                    </>
                  )}
                  {tab === 'past' && appt.status === 'completed' && !appt.has_review && (
                    <button
                      onClick={() => setReviewModal(appt)}
                      className="btn-outline text-sm"
                    >
                      Rate Visit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <CancelAppointmentModal
          appointment={cancelModal}
          isOpen={!!cancelModal}
          onClose={() => setCancelModal(null)}
          onCancelled={handleCancelled}
        />
        <RescheduleAppointmentModal
          appointment={rescheduleModal}
          isOpen={!!rescheduleModal}
          onClose={() => setRescheduleModal(null)}
          onRescheduled={fetchAppointments}
        />
        <ReviewModal
          appointment={reviewModal}
          isOpen={!!reviewModal}
          onClose={() => setReviewModal(null)}
          onSubmitted={fetchAppointments}
        />
      </div>
    </DashboardLayout>
  );
}

export function PatientQueuePage() {
  const location = useLocation();
  const { justBooked, initialQueue, appointmentDate } = location.state || {};

  return (
    <DashboardLayout title="Live Queue">
      <div className="max-w-2xl mx-auto animate-fade-in">
        <LiveQueueWidget
          justBooked={!!justBooked}
          initialQueue={initialQueue || null}
          date={appointmentDate || undefined}
          onCancelled={() => {}}
        />
      </div>
    </DashboardLayout>
  );
}
