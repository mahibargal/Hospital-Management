import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Stethoscope, Clock, FileText, ArrowRight, Heart, Star } from 'lucide-react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import LiveQueueWidget from '../../components/queue/LiveQueueWidget';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';
import { StatCard, Badge } from '../../components/ui/StatCard';
import { appointmentsAPI } from '../../services/api';
import { format } from 'date-fns';
import { parseAppointmentDate } from '../../utils/appointmentDate';
import { useAuth } from '../../context/AuthContext';
import { useTenantPath } from '../../hooks/useTenantPath';

export default function PatientDashboard() {
  const { user } = useAuth();
  const { tenantPath } = useTenantPath();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelModal, setCancelModal] = useState(null);

  const fetchAppointments = () => {
    setLoading(true);
    Promise.all([
      appointmentsAPI.my({ status: 'upcoming', limit: 5 }),
      appointmentsAPI.favoriteDoctors(),
    ])
      .then(([apptRes, favRes]) => {
        setAppointments(apptRes.data.data || []);
        setFavorites(favRes.data.data || []);
      })
      .catch(() => {
        setAppointments([]);
        setFavorites([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAppointments(); }, []);

  const name = user?.profile?.first_name || 'Patient';

  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-8 animate-fade-in">
        <div className="bg-gradient-to-r from-primary-500 to-primary-600 rounded-2xl p-8 text-white">
          <h1 className="text-2xl font-bold mb-2">Hello, {name}!</h1>
          <p className="text-primary-100">Manage your health appointments and track your live queue status.</p>
          <div className="flex flex-wrap gap-3 mt-6">
            <Link to={tenantPath('/patient/doctors')} className="bg-white text-primary-600 px-5 py-2.5 rounded-xl font-medium hover:bg-primary-50 transition-colors flex items-center gap-2">
              <Stethoscope className="w-4 h-4" /> Find Doctors
            </Link>
            <Link to={tenantPath('/patient/appointments')} className="bg-white/20 hover:bg-white/30 px-5 py-2.5 rounded-xl font-medium transition-colors flex items-center gap-2">
              <Calendar className="w-4 h-4" /> My Appointments
            </Link>
          </div>
        </div>

        {favorites.length > 0 && (
          <div className="card p-6 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500 fill-rose-500" /> Favorite Doctors
              </h3>
              <Link to={tenantPath('/patient/doctors')} className="text-primary-500 text-sm hover:underline">
                View all
              </Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {favorites.slice(0, 3).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => navigate(tenantPath(`/patient/doctors/${doc.id}`))}
                  className="text-left p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-primary-50 dark:hover:bg-primary-950/20 transition-colors"
                >
                  <p className="font-medium">Dr. {doc.first_name} {doc.last_name}</p>
                  <p className="text-sm text-primary-500">{doc.specialization}</p>
                  <div className="flex items-center justify-between mt-2 text-sm">
                    <span className="flex items-center gap-1 text-slate-500">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> {doc.rating}
                    </span>
                    <span className="font-semibold text-secondary-600">₹{doc.consultation_fee}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-8">
          <LiveQueueWidget onCancelled={fetchAppointments} />

          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <StatCard title="Upcoming" value={appointments.length} icon={Calendar} color="primary" loading={loading} />
              <StatCard title="Visit Count" value={user?.profile?.visit_count || 0} icon={FileText} color="secondary" />
            </div>

            <div className="card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Upcoming Appointments</h3>
                <Link to={tenantPath('/patient/appointments')} className="text-primary-500 text-sm flex items-center gap-1 hover:underline">
                  View all <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              {loading ? (
                <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />)}</div>
              ) : appointments.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-8">No upcoming appointments</p>
              ) : (
                <div className="space-y-3">
                  {appointments.slice(0, 3).map((appt) => (
                    <div key={appt.id} className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                      <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900 flex items-center justify-center">
                        <Clock className="w-5 h-5 text-primary-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">Dr. {appt.doctor_first} {appt.doctor_last}</p>
                        <p className="text-sm text-slate-500">
                          {format(parseAppointmentDate(appt.appointment_date), 'MMM d, yyyy')} at {appt.appointment_time?.substring(0, 5)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant={appt.status === 'confirmed' ? 'success' : 'info'}>{appt.status}</Badge>
                        {!['cancelled', 'completed', 'in_progress'].includes(appt.status) && (
                          <button
                            onClick={() => setCancelModal(appt)}
                            className="text-xs text-rose-500 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <CancelAppointmentModal
          appointment={cancelModal}
          isOpen={!!cancelModal}
          onClose={() => setCancelModal(null)}
          onCancelled={fetchAppointments}
        />
      </div>
    </DashboardLayout>
  );
}
