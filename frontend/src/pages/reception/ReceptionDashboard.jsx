import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserPlus, Search, CreditCard, Calendar, CheckCircle, Phone, SkipForward, Stethoscope, Clock, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { StatCard, Badge, Modal } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { receptionAPI, doctorsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTenantPath } from '../../hooks/useTenantPath';
import { PatientInfoPanel } from '../../components/patients/PatientDetailPanel';
import CollectPaymentModal from '../../components/billing/CollectPaymentModal';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';
import { localTodayStr } from '../../utils/appointmentDate';
import clsx from 'clsx';

function AssignedDoctorBanner({ profile }) {
  if (!profile?.doctor_first) return null;
  return (
    <div className="card p-4 flex items-center gap-3 bg-primary-50 dark:bg-primary-950/30 border-primary-100 dark:border-primary-900">
      <Stethoscope className="w-8 h-8 text-primary-500 shrink-0" />
      <div>
        <p className="text-sm text-slate-500">Your assigned doctor</p>
        <p className="font-semibold">Dr. {profile.doctor_first} {profile.doctor_last} — {profile.specialization || 'Consultant'}</p>
      </div>
    </div>
  );
}

export default function ReceptionDashboard() {
  const { user } = useAuth();
  const { tenantPath } = useTenantPath();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const today = localTodayStr();

  useEffect(() => {
    receptionAPI.dashboard(today)
      .then(({ data }) => setStats(data.data))
      .catch(() => toast.error('Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [today]);

  return (
    <DashboardLayout title="Reception Dashboard">
      <div className="space-y-8 animate-fade-in">
        <AssignedDoctorBanner profile={user?.profile} />

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard title="Walk-ins Today" value={stats?.walk_ins_today ?? 0} icon={UserPlus} color="primary" loading={loading} />
          <StatCard title="Appointments Today" value={stats?.appointments_today ?? 0} icon={Calendar} color="secondary" loading={loading} />
          <StatCard title="In Queue" value={stats?.in_queue ?? 0} icon={Search} color="rose" loading={loading} />
          <StatCard title="Pending Payments" value={stats?.pending_payments ?? 0} icon={CreditCard} color="amber" loading={loading} />
          <StatCard title="Collected Today" value={`₹${stats?.payments_today ?? 0}`} icon={CreditCard} color="secondary" loading={loading} />
        </div>
        <div className="grid md:grid-cols-4 gap-4">
          <Link to={tenantPath('/reception/queue')} className="card p-6 hover:shadow-lg transition-all hover:-translate-y-1 text-center block">
            <Phone className="w-8 h-8 text-primary-500 mx-auto mb-3" />
            <h3 className="font-semibold">Live Queue</h3>
            <p className="text-sm text-slate-500 mt-1">Call next & manage patients</p>
          </Link>
          <Link to={tenantPath('/reception/add-patient')} className="card p-6 hover:shadow-lg transition-all hover:-translate-y-1 text-center block">
            <UserPlus className="w-8 h-8 text-secondary-500 mx-auto mb-3" />
            <h3 className="font-semibold">Add Patient</h3>
            <p className="text-sm text-slate-500 mt-1">Register a new patient</p>
          </Link>
          <Link to={tenantPath('/reception/billing')} className="card p-6 hover:shadow-lg transition-all hover:-translate-y-1 text-center block">
            <CreditCard className="w-8 h-8 text-amber-500 mx-auto mb-3" />
            <h3 className="font-semibold">Collect Payment</h3>
            <p className="text-sm text-slate-500 mt-1">Mark payments as received</p>
          </Link>
          <Link to={tenantPath('/reception/walk-in')} className="card p-6 hover:shadow-lg transition-all hover:-translate-y-1 text-center block">
            <Calendar className="w-8 h-8 text-rose-500 mx-auto mb-3" />
            <h3 className="font-semibold">Walk-in</h3>
            <p className="text-sm text-slate-500 mt-1">Book walk-in for today</p>
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
}


export function AddPatientPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    firstName: '', lastName: '', phone: '', email: '', age: '', gender: '', address: '', bloodGroup: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await receptionAPI.registerPatient({
        ...form,
        age: form.age ? parseInt(form.age, 10) : undefined,
      });
      toast.success(`Patient added! Default login password: ${data.data.defaultPassword}`);
      setForm({ firstName: '', lastName: '', phone: '', email: '', age: '', gender: '', address: '', bloodGroup: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="Add Patient">
      <div className="max-w-xl space-y-6 animate-fade-in">
        <AssignedDoctorBanner profile={user?.profile} />
        <form onSubmit={handleSubmit} className="card p-8 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">First Name *</label>
              <input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Last Name *</label>
              <input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="input-field" required />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Phone *</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Email (optional)</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" placeholder="Auto-generated from phone if empty" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Age</label>
              <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="input-field">
                <option value="">Select</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input-field" />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? 'Registering...' : 'Register Patient'}
          </button>
          <p className="text-xs text-slate-400 text-center">New patients can log in with their email and default password Password@123</p>
        </form>
      </div>
    </DashboardLayout>
  );
}


export function WalkInPage() {
  const { tenantPath } = useTenantPath();
  const { user } = useAuth();
  const doctorId = user?.profile?.doctor_id;
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [dayBlocked, setDayBlocked] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const [isEmergency, setIsEmergency] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [form, setForm] = useState({
    patientId: '',
    appointmentDate: localTodayStr(),
    appointmentTime: '',
  });

  const loadSlots = useCallback(() => {
    if (!doctorId || !form.appointmentDate) return;
    setSlotsLoading(true);
    doctorsAPI.slots(doctorId, form.appointmentDate)
      .then(({ data }) => {
        setSlots(data.data || []);
        setDayBlocked(data.blocked ? (data.reason || 'Doctor unavailable') : null);
      })
      .catch(() => {
        setSlots([]);
        setDayBlocked(null);
      })
      .finally(() => setSlotsLoading(false));
  }, [doctorId, form.appointmentDate]);

  const availableSlots = useMemo(() => slots.filter((slot) => {
    if (slot.available === false) return false;
    const slotTime = new Date(`${form.appointmentDate}T${slot.time}:00`);
    return slotTime.getTime() > now.getTime();
  }), [slots, form.appointmentDate, now]);

  useEffect(() => {
    loadSlots();
    const isToday = form.appointmentDate === localTodayStr();
    if (!isToday) return undefined;

    const timer = setInterval(() => {
      setNow(new Date());
      loadSlots();
    }, 30000);

    const onFocus = () => loadSlots();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadSlots, form.appointmentDate]);

  useEffect(() => {
    if (isEmergency) return;
    if (availableSlots.length === 0) {
      setForm((f) => (f.appointmentTime ? { ...f, appointmentTime: '' } : f));
      return;
    }
    const selected = form.appointmentTime?.substring(0, 5);
    if (!availableSlots.some((s) => s.time === selected)) {
      setForm((f) => ({ ...f, appointmentTime: availableSlots[0].time }));
    }
  }, [availableSlots, form.appointmentTime, isEmergency]);

  const searchPatients = async (q) => {
    setSearch(q);
    setForm((f) => ({ ...f, patientId: '' }));
    if (q.length < 2) { setPatients([]); return; }
    try {
      const { data } = await receptionAPI.searchPatients(q);
      setPatients(data.data);
    } catch {
      setPatients([]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.patientId) {
      toast.error('Please select a patient from search results');
      return;
    }
    if (!isEmergency && !form.appointmentTime) {
      toast.error('Please select an available time slot');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ...form,
        appointmentDate: isEmergency ? localTodayStr() : form.appointmentDate,
        isEmergency,
        emergencyReason: isEmergency ? emergencyReason.trim() || undefined : undefined,
      };
      if (!isEmergency) {
        const time = form.appointmentTime.includes(':') && form.appointmentTime.split(':').length === 2
          ? form.appointmentTime + ':00' : form.appointmentTime;
        payload.appointmentTime = time;
      }
      const { data } = await receptionAPI.walkIn(payload);
      toast.success(
        isEmergency
          ? `Emergency registered! Priority queue #${data.data.queue_number || data.data.queueNumber}`
          : `Walk-in registered! Queue #${data.data.queue_number || data.data.queueNumber}`
      );
      setForm({ patientId: '', appointmentDate: localTodayStr(), appointmentTime: '' });
      setSearch('');
      setIsEmergency(false);
      setEmergencyReason('');
      loadSlots();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="Walk-in Registration">
      <div className="max-w-xl space-y-6 animate-fade-in">
        <AssignedDoctorBanner profile={user?.profile} />
        <div className="flex justify-end">
          <Link to={tenantPath('/reception/add-patient')} className="text-sm text-primary-500 hover:underline">+ Register new patient first</Link>
        </div>
      <form onSubmit={handleSubmit} className="card p-8 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1.5">Search Patient</label>
          <input value={search} onChange={(e) => searchPatients(e.target.value)} className="input-field" placeholder="Type name or phone (min 2 chars)..." />
          {form.patientId && <p className="text-sm text-secondary-600 mt-1">Selected: {search}</p>}
          {patients.length > 0 && (
            <div className="mt-2 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
              {patients.map((p) => (
                <button type="button" key={p.id}
                  onClick={() => { setForm({ ...form, patientId: p.id }); setSearch(`${p.first_name} ${p.last_name}`); setPatients([]); }}
                  className="w-full text-left px-4 py-2 hover:bg-primary-50 dark:hover:bg-primary-950 text-sm border-b border-slate-100 dark:border-slate-800 last:border-0">
                  {p.first_name} {p.last_name} — {p.phone || p.email}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 overflow-hidden">
          <label className="flex items-start gap-3 p-4 cursor-pointer bg-rose-50/50 dark:bg-rose-950/20">
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsEmergency(checked);
                if (checked) {
                  setForm((f) => ({ ...f, appointmentDate: localTodayStr(), appointmentTime: '' }));
                }
              }}
              className="mt-1 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            <div>
              <span className="font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Emergency walk-in
              </span>
              <p className="text-xs text-rose-600/80 dark:text-rose-400/80 mt-1">
                Skip slot selection — register immediately and prioritize in queue (today only).
              </p>
            </div>
          </label>
          {isEmergency && (
            <div className="px-4 pb-4 pt-0 bg-rose-50/50 dark:bg-rose-950/20">
              <label className="block text-sm font-medium mb-1.5 text-rose-800 dark:text-rose-200">Reason (optional)</label>
              <input
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
                className="input-field"
                placeholder="e.g. chest pain, accident, severe bleeding..."
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Date</label>
          <input
            type="date"
            value={isEmergency ? localTodayStr() : form.appointmentDate}
            min={localTodayStr()}
            disabled={isEmergency}
            onChange={(e) => setForm({ ...form, appointmentDate: e.target.value, appointmentTime: '' })}
            className="input-field disabled:opacity-60"
            required
          />
        </div>
        {!isEmergency && (
        <div>
          <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Available time slots
          </label>
          {!doctorId ? (
            <p className="text-sm text-rose-500">No assigned doctor — contact admin.</p>
          ) : slotsLoading ? (
            <div className="h-24 animate-pulse bg-slate-100 dark:bg-slate-800 rounded-xl" />
          ) : dayBlocked ? (
            <p className="text-sm text-slate-500 py-4 text-center">{dayBlocked}</p>
          ) : availableSlots.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No available slots for this date{form.appointmentDate === localTodayStr() ? ' after the current time' : ''}.
            </p>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1">
              {availableSlots.map((slot) => (
                <button
                  key={slot.time}
                  type="button"
                  onClick={() => setForm({ ...form, appointmentTime: slot.time })}
                  className={clsx(
                    'py-2.5 rounded-xl text-sm font-medium transition-all',
                    form.appointmentTime?.substring(0, 5) === slot.time
                      ? 'bg-primary-500 text-white shadow-md'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-primary-100 dark:hover:bg-primary-900'
                  )}
                >
                  {slot.time}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-slate-400 mt-2">
            Only free slots are shown. Past times and booked slots are hidden.
          </p>
        </div>
        )}
        {isEmergency && (
          <div className="rounded-xl bg-rose-100 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 text-sm text-rose-800 dark:text-rose-200">
            Patient will be registered at the current time and placed at the <strong>front of the queue</strong> (next after the doctor&apos;s current patient).
          </div>
        )}
        <button
          type="submit"
          disabled={loading || (!isEmergency && (!form.appointmentTime || availableSlots.length === 0))}
          className={clsx('w-full', isEmergency ? 'btn-primary bg-rose-600 hover:bg-rose-700 border-rose-600' : 'btn-primary')}
        >
          {loading ? 'Registering...' : isEmergency ? 'Register Emergency Walk-in' : 'Register Walk-in & Print Token'}
        </button>
      </form>
      </div>
    </DashboardLayout>
  );
}


export function ReceptionAppointmentsPage() {
  const { tenantPath } = useTenantPath();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(localTodayStr());
  const [cancelModal, setCancelModal] = useState(null);

  const fetchAppointments = useCallback(() => {
    setLoading(true);
    receptionAPI.appointments({ date })
      .then(({ data }) => setAppointments(data.data))
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, [date]);

  useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

  const handleCancel = async () => {
    try {
      await receptionAPI.cancelAppointment(cancelModal.id);
      toast.success('Appointment cancelled');
      setCancelModal(null);
      fetchAppointments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel');
    }
  };

  return (
    <DashboardLayout title="Appointments">
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-wrap gap-4 items-center">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field w-auto" />
          <Link to={tenantPath('/reception/walk-in')} className="btn-primary text-sm">+ New Walk-in</Link>
        </div>

        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
        ) : appointments.length === 0 ? (
          <EmptyState icon={Calendar} title="No appointments" description="No appointments found for this date." />
        ) : (
          <div className="space-y-3">
            {appointments.map((a) => (
              <div key={a.id} className="card p-4 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex-1">
                  <p className="font-semibold">{a.patient_first} {a.patient_last}</p>
                  <p className="text-sm text-slate-500">Dr. {a.doctor_first} {a.doctor_last} • {a.appointment_time?.substring(0, 5)}</p>
                  {a.queue_number && <p className="text-sm text-primary-500">Queue #{a.queue_number}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={a.type === 'walk_in' ? 'warning' : 'info'}>{a.type?.replace('_', ' ')}</Badge>
                  <Badge variant={a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'default'}>{a.status}</Badge>
                  {!['cancelled', 'completed'].includes(a.status) && (
                    <button onClick={() => setCancelModal(a)} className="btn-outline text-sm text-rose-500">Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <Modal isOpen={!!cancelModal} onClose={() => setCancelModal(null)} title="Cancel Appointment">
          <p className="text-sm text-slate-500 mb-4">Cancel appointment for {cancelModal?.patient_first} {cancelModal?.patient_last}?</p>
          <div className="flex gap-3">
            <button onClick={() => setCancelModal(null)} className="btn-outline flex-1">Keep</button>
            <button onClick={handleCancel} className="bg-rose-500 hover:bg-rose-600 text-white flex-1 py-2.5 rounded-xl font-medium">Cancel</button>
          </div>
        </Modal>
      </div>
    </DashboardLayout>
  );
}


export function ReceptionQueuePage() {
  const { user } = useAuth();
  const { tenantPath } = useTenantPath();
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(false);
  const [patientData, setPatientData] = useState(null);
  const [patientLoading, setPatientLoading] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [queueError, setQueueError] = useState(null);
  const today = localTodayStr();

  const loadPatient = useCallback(async (patientId) => {
    setPatientLoading(true);
    try {
      if (!patientId) {
        const { data: res } = await receptionAPI.currentPatient(today);
        setPatientData(res.data);
        if (res.data?.patient?.id) setSelectedPatientId(res.data.patient.id);
        return;
      }
      const { data: res } = await receptionAPI.getPatient(patientId);
      const queueItem = queue?.queue?.find((q) => q.patient_id === patientId);
      setPatientData({
        patient: res.data.patient,
        appointment: queueItem ? {
          id: queueItem.id,
          queue_number: queueItem.queue_number,
          appointment_time: queueItem.appointment_time,
          status: queueItem.status,
        } : null,
      });
    } catch {
      setPatientData(null);
    } finally {
      setPatientLoading(false);
    }
  }, [today, queue?.queue]);

  const fetchQueue = useCallback(() => {
    setLoading(true);
    setQueueError(null);
    receptionAPI.queue(today)
      .then(({ data }) => setQueue(data.data))
      .catch((err) => {
        setQueue(null);
        setQueueError(err.response?.data?.message || 'Failed to load queue');
      })
      .finally(() => setLoading(false));
  }, [today]);

  useEffect(() => { fetchQueue(); const t = setInterval(fetchQueue, 15000); return () => clearInterval(t); }, [fetchQueue]);

  useEffect(() => {
    if (!loading) loadPatient(selectedPatientId);
  }, [loading, selectedPatientId, loadPatient]);

  const handleCallNext = async () => {
    try {
      await receptionAPI.callNext(today);
      toast.success('Called next patient');
      fetchQueue();
      setSelectedPatientId(null);
      loadPatient(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const canCompleteStatus = (status) => ['in_progress', 'confirmed', 'waiting', 'scheduled'].includes(status);

  const handleComplete = async (appointmentId, status) => {
    if (status && !canCompleteStatus(status)) {
      toast.error(status === 'completed' ? 'This appointment is already completed' : `Cannot complete — status is ${status}`);
      fetchQueue();
      return;
    }
    try {
      const { data } = await receptionAPI.completePatient(appointmentId, today);
      toast.success('Consultation complete — invoice ready for payment');
      if (data.data?.invoice) {
        toast('Collect payment when patient leaves', { icon: '💳' });
      }
      fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const handleSkip = async (appointmentId) => {
    try {
      await receptionAPI.skipPatient(appointmentId, today);
      toast.success('Patient skipped');
      fetchQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  const session = queue?.session;
  const items = queue?.queue || [];
  const waitingCount = items.filter((q) => ['confirmed', 'waiting', 'scheduled'].includes(q.status)).length;

  return (
    <DashboardLayout title="Live Queue">
      <div className="space-y-6 animate-fade-in">
        <AssignedDoctorBanner profile={user?.profile} />

        <div className="flex flex-wrap gap-4 items-center">
          <button onClick={handleCallNext} disabled={waitingCount === 0} className="btn-primary flex items-center gap-2 disabled:opacity-50">
            <Phone className="w-4 h-4" /> Call Next
          </button>
          {session && (
            <span className="text-sm text-slate-500">
              Serving: <strong className="text-primary-500">#{session.current_serving || 0}</strong>
              {session.is_paused && <Badge variant="warning" className="ml-2">Paused</Badge>}
            </span>
          )}
          <Link to={tenantPath('/reception/billing')} className="btn-outline text-sm ml-auto">Go to Payments →</Link>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <PatientInfoPanel
              patient={patientData?.patient}
              appointment={patientData?.appointment}
              loading={patientLoading}
              title={patientData?.appointment?.status === 'in_progress' ? 'Ongoing Patient' : 'Patient Information'}
            />
            {patientData?.patient && patientData?.appointment?.id && (
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="btn-outline w-full flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                Collect Payment
              </button>
            )}
            {patientData?.patient && !patientData?.appointment?.id && (
              <p className="text-xs text-slate-500 text-center">Select a patient from the queue to collect payment for this visit.</p>
            )}
          </div>

          {loading && !queue ? (
            <div className="card h-48 animate-pulse" />
          ) : queueError ? (
            <EmptyState icon={Calendar} title="Could not load queue" description={queueError} />
          ) : items.length === 0 ? (
            <EmptyState icon={Calendar} title="Queue empty" description={`No patients in queue for Dr. ${user?.profile?.doctor_last || 'your doctor'} on ${today}.`} />
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                    <th className="text-left py-3 px-4">#</th>
                    <th className="text-left py-3 px-4">Patient</th>
                    <th className="text-left py-3 px-4">Time</th>
                    <th className="text-left py-3 px-4">Status</th>
                    <th className="text-left py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => { setSelectedPatientId(item.patient_id); loadPatient(item.patient_id); }}
                      className={clsx(
                        'border-b border-slate-50 dark:border-slate-800/50 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30',
                        selectedPatientId === item.patient_id && 'bg-primary-50 dark:bg-primary-950/20'
                      )}
                    >
                      <td className="py-3 px-4 font-bold">{item.queue_number}</td>
                      <td className="py-3 px-4">{item.first_name} {item.last_name}</td>
                      <td className="py-3 px-4">{item.appointment_time?.substring(0, 5)}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge>{item.status}</Badge>
                          {item.type === 'emergency' && <Badge variant="warning">Emergency</Badge>}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {item.status !== 'completed' && item.status !== 'cancelled' && (
                          <div className="flex gap-1">
                            <button onClick={(e) => { e.stopPropagation(); handleComplete(item.id, item.status); }} className="p-1.5 rounded-lg bg-secondary-100 text-secondary-600 hover:bg-secondary-200 disabled:opacity-40" disabled={!canCompleteStatus(item.status)} title="Complete">
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleSkip(item.id); }} className="p-1.5 rounded-lg bg-amber-100 text-amber-600 hover:bg-amber-200" title="Skip">
                              <SkipForward className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <CollectPaymentModal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        patientId={patientData?.patient?.id}
        appointmentId={patientData?.appointment?.id}
        patientName={patientData?.patient ? `${patientData.patient.first_name} ${patientData.patient.last_name}` : ''}
        role="reception"
        onCollected={fetchQueue}
      />
    </DashboardLayout>
  );
}


export function ReceptionBillingPage() {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [payModal, setPayModal] = useState(null);
  const [form, setForm] = useState({ amount: '', paymentMethod: 'cash', transactionId: '' });

  const loadInvoices = useCallback(() => {
    receptionAPI.invoices({ status: filter === 'all' ? undefined : filter, q: search || undefined })
      .then(({ data }) => setInvoices(data.data))
      .catch(() => setInvoices([]));
  }, [filter, search]);

  useEffect(() => { loadInvoices(); }, [loadInvoices]);

  const handlePay = async (e) => {
    e.preventDefault();
    try {
      await receptionAPI.collectPayment({
        invoiceId: payModal.id,
        amount: parseFloat(form.amount) || parseFloat(payModal.total_amount),
        paymentMethod: form.paymentMethod,
        transactionId: form.transactionId,
      });
      toast.success('Payment marked as received');
      setPayModal(null);
      setForm({ amount: '', paymentMethod: 'cash', transactionId: '' });
      loadInvoices();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Payment failed');
    }
  };

  const pending = invoices.filter((i) => i.status !== 'paid');
  const paid = invoices.filter((i) => i.status === 'paid');

  return (
    <DashboardLayout title="Payments">
      <div className="space-y-6 animate-fade-in">
        <AssignedDoctorBanner profile={user?.profile} />

        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex gap-2">
            {['pending', 'paid', 'all'].map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2 rounded-xl text-sm font-medium capitalize ${filter === f ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {f === 'pending' ? 'Awaiting Payment' : f}
              </button>
            ))}
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="input-field flex-1 min-w-[200px]" placeholder="Search patient or invoice..." onKeyDown={(e) => e.key === 'Enter' && loadInvoices()} />
          <button onClick={loadInvoices} className="btn-outline">Refresh</button>
        </div>

        {filter !== 'paid' && pending.length > 0 && (
          <div>
            <h3 className="font-semibold mb-3 text-amber-600 dark:text-amber-400">Patients leaving — collect payment</h3>
            <div className="space-y-3">
              {pending.map((inv) => (
                <div key={inv.id} className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-amber-400">
                  <div>
                    <p className="font-semibold">{inv.patient_first} {inv.patient_last}</p>
                    <p className="text-sm text-slate-500">{inv.invoice_number} • Dr. {inv.doctor_first} {inv.doctor_last}</p>
                    <p className="text-xs text-slate-400">{format(new Date(inv.created_at), 'MMM d, yyyy h:mm a')}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold">₹{inv.total_amount}</span>
                    <button
                      onClick={() => {
                        const defaultAmount = inv.discount_percent > 0 ? inv.subtotal : inv.total_amount;
                        setPayModal(inv);
                        setForm({ amount: String(defaultAmount), paymentMethod: 'cash', transactionId: '' });
                      }}
                      className="btn-primary text-sm"
                    >
                      Collect Payment
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(filter === 'paid' || filter === 'all') && paid.length > 0 && (
          <div>
            <h3 className="font-semibold mb-3 text-secondary-600">Received payments</h3>
            <div className="space-y-3">
              {paid.map((inv) => (
                <div key={inv.id} className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 opacity-80">
                  <div>
                    <p className="font-semibold">{inv.patient_first} {inv.patient_last}</p>
                    <p className="text-sm text-slate-500">{inv.invoice_number}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold">₹{inv.total_amount}</span>
                    <Badge variant="success">Received</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {invoices.length === 0 && (
          <EmptyState icon={CreditCard} title="No invoices" description="Invoices appear here when consultations are completed." />
        )}

        <Modal isOpen={!!payModal} onClose={() => setPayModal(null)} title="Collect Payment">
          <form onSubmit={handlePay} className="space-y-4">
            <p className="text-sm">Patient: <strong>{payModal?.patient_first} {payModal?.patient_last}</strong></p>
            <p className="text-sm">Standard fee: <strong>₹{payModal?.subtotal ?? payModal?.total_amount}</strong></p>
            {payModal?.discount_percent > 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Repeat visitor — system loyalty discount {payModal.discount_percent}% would be ₹{payModal.total_amount}. Enter the amount actually received.
              </p>
            )}
            <div>
              <label className="block text-sm font-medium mb-1.5">Amount received (₹)</label>
              <input type="number" min="1" step="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="input-field" required />
              <p className="text-xs text-slate-400 mt-1">Custom amount allowed — partial payments supported</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Payment Method</label>
              <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className="input-field">
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="upi">UPI</option>
                <option value="online">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Transaction ID (optional)</label>
              <input value={form.transactionId} onChange={(e) => setForm({ ...form, transactionId: e.target.value })} className="input-field" placeholder="UPI ref, receipt no..." />
            </div>
            <button type="submit" className="btn-primary w-full">Confirm Payment Received</button>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}


export function ReceptionSearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [payPatient, setPayPatient] = useState(null);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const { data } = await receptionAPI.searchPatients(query);
      if (data.data.length > 0) {
        setResults(data.data.map((p) => ({ ...p, type: 'patient' })));
      } else {
        const { miscAPI } = await import('../../services/api');
        const res = await miscAPI.search(query);
        setResults(res.data.data);
      }
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="Search">
      <div className="space-y-6 animate-fade-in">
        <div className="flex gap-3">
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input-field flex-1" placeholder="Search patients, doctors..." onKeyDown={(e) => e.key === 'Enter' && handleSearch()} />
          <button onClick={handleSearch} disabled={loading} className="btn-primary">{loading ? '...' : 'Search'}</button>
        </div>
        <div className="space-y-2">
          {results.map((r, i) => (
            <div key={r.id || i} className="card p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-medium">{r.first_name} {r.last_name}</span>
                {r.phone && <span className="text-sm text-slate-500 ml-2">{r.phone}</span>}
                {r.email && <span className="text-sm text-slate-500 ml-2">{r.email}</span>}
              </div>
              <div className="flex items-center gap-2">
                {(r.type === 'patient' || !r.type) && r.id && (
                  <button
                    type="button"
                    onClick={() => setPayPatient(r)}
                    className="btn-outline text-sm flex items-center gap-1.5"
                  >
                    <CreditCard className="w-4 h-4" />
                    Collect Payment
                  </button>
                )}
                <span className="text-xs bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full capitalize">{r.type || 'patient'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <CollectPaymentModal
        isOpen={!!payPatient}
        onClose={() => setPayPatient(null)}
        patientId={payPatient?.id}
        patientName={payPatient ? `${payPatient.first_name} ${payPatient.last_name}` : ''}
        role="reception"
      />
    </DashboardLayout>
  );
}

export function ReceptionProfilePage() {
  const { user } = useAuth();

  return (
    <DashboardLayout title="My Profile">
      <div className="max-w-md space-y-6 animate-fade-in">
        <div className="card p-6">
          <p className="text-sm text-slate-500">Login ID</p>
          <p className="font-medium">{user?.email}</p>
          {user?.profile?.doctor_first && (
            <p className="text-sm text-slate-500 mt-3">
              Assigned to Dr. {user.profile.doctor_first} {user.profile.doctor_last}
            </p>
          )}
        </div>
        <ChangePasswordForm />
      </div>
    </DashboardLayout>
  );
}
