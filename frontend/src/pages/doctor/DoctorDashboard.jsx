import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Users, CheckCircle, Clock, XCircle, DollarSign, Pause, Play, SkipForward, Phone, Wifi, UserPlus, Star, TrendingUp, CreditCard, Upload, Trash2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { StatCard, Badge, Pagination } from '../../components/ui/StatCard';
import { dashboardAPI, queueAPI, doctorAPI } from '../../services/api';
import { useQueueSocket } from '../../hooks/useQueueSocket';
import { useAuth } from '../../context/AuthContext';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import { DoctorPatientPanel } from '../../components/patients/PatientDetailPanel';
import PrescriptionForm from '../../components/prescriptions/PrescriptionForm';
import CollectPaymentModal from '../../components/billing/CollectPaymentModal';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';
import clsx from 'clsx';

export default function DoctorDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [patientData, setPatientData] = useState(null);
  const [patientLoading, setPatientLoading] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [prescriptionSaved, setPrescriptionSaved] = useState({});
  const [completingId, setCompletingId] = useState(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const today = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const fetchData = useCallback(() => {
    dashboardAPI.doctor()
      .then(({ data: res }) => setData(res.data))
      .catch(() => toast.error('Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  const loadPatient = useCallback(async (patientId, queueRows) => {
    setPatientLoading(true);
    try {
      if (!patientId) {
        const { data: res } = await queueAPI.currentPatient(today);
        setPatientData(res.data);
        if (res.data?.patient?.id) setSelectedPatientId(res.data.patient.id);
        if (res.data?.appointment?.id && res.data.appointment.hasPrescription) {
          setPrescriptionSaved((prev) => ({ ...prev, [res.data.appointment.id]: true }));
        }
        return;
      }
      const { data: res } = await doctorAPI.patientHistory(patientId);
      const queueItem = (queueRows || data?.queue?.queue || []).find((q) => q.patient_id === patientId);
      let hasPrescription = false;
      if (queueItem?.id) {
        try {
          const { data: rx } = await doctorAPI.getAppointmentPrescription(queueItem.id);
          hasPrescription = !!rx.data;
          if (hasPrescription) setPrescriptionSaved((prev) => ({ ...prev, [queueItem.id]: true }));
        } catch { /* no prescription yet */ }
      }
      setPatientData({
        patient: res.data.patient,
        history: res.data.history,
        appointment: queueItem ? {
          id: queueItem.id,
          queue_number: queueItem.queue_number,
          appointment_time: queueItem.appointment_time,
          status: queueItem.status,
          hasPrescription,
        } : null,
      });
    } catch {
      setPatientData(null);
    } finally {
      setPatientLoading(false);
    }
  }, [today, data?.queue?.queue]);

  const handleDoctorUpdate = useCallback((queueData) => {
    if (!queueData) return;
    setData((prev) => {
      if (!prev) return prev;
      const waiting = (queueData.queue || []).filter((q) =>
        ['confirmed', 'waiting', 'scheduled'].includes(q.status)
      ).length;
      return {
        ...prev,
        stats: { ...prev.stats, waiting },
        queue: queueData,
      };
    });
    queueAPI.currentPatient(today).then(({ data: res }) => {
      if (!selectedPatientId) setPatientData(res.data);
    }).catch(() => toast.error('Failed to refresh queue'));
  }, [today, selectedPatientId]);

  const { connected } = useQueueSocket({
    channel: 'queue',
    doctorId: user?.profile?.id,
    date: today,
    enabled: !!user?.profile?.id,
    onDoctorUpdate: handleDoctorUpdate,
  });

  useEffect(() => {
    fetchData();
    if (connected) return;
    const t = setInterval(fetchData, 30000);
    return () => clearInterval(t);
  }, [fetchData, connected]);

  useEffect(() => {
    if (!loading) loadPatient(selectedPatientId);
  }, [loading, selectedPatientId, loadPatient]);

  if (loading) return <DashboardLayout title="Dashboard"><DashboardSkeleton /></DashboardLayout>;

  const stats = data?.stats || {};
  const queue = data?.queue?.queue || [];
  const session = data?.queue?.session;
  const appt = patientData?.appointment;
  const canWritePrescription = appt && ['in_progress', 'completed'].includes(appt.status);

  const canCompleteStatus = (status) => ['in_progress', 'confirmed', 'waiting', 'scheduled'].includes(status);

  const handleCompleteAppointment = async (item, e) => {
    e?.stopPropagation();
    if (!canCompleteStatus(item.status)) {
      toast.error(
        item.status === 'completed'
          ? 'This appointment is already completed'
          : `Cannot complete — status is ${item.status}`
      );
      fetchData();
      return;
    }
    if (completingId) return;

    let hasPrescription = prescriptionSaved[item.id];
    if (!hasPrescription) {
      try {
        const { data: rx } = await doctorAPI.getAppointmentPrescription(item.id);
        hasPrescription = !!rx.data;
      } catch {
        hasPrescription = false;
      }
    }
    if (!hasPrescription) {
      const proceed = window.confirm(
        'No prescription has been submitted for this patient.\n\nComplete the appointment anyway?'
      );
      if (!proceed) return;
    }
    try {
      setCompletingId(item.id);
      await queueAPI.complete(item.id, today);
      toast.success('Consultation completed');
      fetchData();
      setSelectedPatientId(null);
      loadPatient(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete');
      fetchData();
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-8 animate-fade-in">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Today's Patients" value={stats.today_patients || 0} icon={Users} color="primary" />
          <StatCard title="Completed" value={stats.completed || 0} icon={CheckCircle} color="secondary" />
          <StatCard title="Waiting" value={stats.waiting || 0} icon={Clock} color="amber" />
          <StatCard title="Revenue Today" value={`₹${stats.today_revenue || 0}`} icon={DollarSign} color="rose" />
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <StatCard title="Pending" value={stats.pending || 0} icon={Clock} />
          <StatCard title="Cancelled" value={stats.cancelled || 0} icon={XCircle} color="rose" />
          <StatCard title="Total Revenue" value={`₹${stats.total_revenue || 0}`} icon={DollarSign} color="secondary" />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <DoctorPatientPanel
              patient={patientData?.patient}
              appointment={patientData?.appointment}
              history={patientData?.history}
              loading={patientLoading}
              title={patientData?.appointment?.status === 'in_progress' ? 'Ongoing Patient' : 'Patient Details'}
            />
            <PrescriptionForm
              appointmentId={canWritePrescription ? appt?.id : null}
              patientId={patientData?.patient?.id}
              patientName={patientData?.patient ? `${patientData.patient.first_name} ${patientData.patient.last_name}` : ''}
              isActive={canWritePrescription}
              onSaved={(apptId) => setPrescriptionSaved((prev) => ({ ...prev, [apptId]: true }))}
            />
            {patientData?.patient && !data?.hasActiveReceptionist && (
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="btn-outline w-full flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                Collect Payment
              </button>
            )}
            {patientData?.patient && data?.hasActiveReceptionist && (
              <p className="text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-3 text-center">
                Payment is collected by your receptionist at the front desk.
              </p>
            )}
          </div>

          <div className="card p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-lg font-semibold flex items-center gap-2">
                Live Queue
                {connected && (
                  <span className="text-xs font-normal flex items-center gap-1 text-secondary-500 bg-secondary-50 dark:bg-secondary-950 px-2 py-0.5 rounded-full">
                    <Wifi className="w-3 h-3" /> Live
                  </span>
                )}
              </h3>
              <p className="text-sm text-slate-500">
                Currently serving: <span className="font-bold text-primary-500">#{session?.current_serving || 0}</span>
                {session?.is_paused && <Badge variant="warning" className="ml-2">Paused</Badge>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <QueueAction
                icon={Phone}
                label="Call Next"
                action={() => queueAPI.callNext(today).then(() => loadPatient(null))}
                onSuccess={fetchData}
                primary
                disabled={queue.filter((q) => ['confirmed', 'waiting', 'scheduled'].includes(q.status)).length === 0}
                disabledHint="No patients waiting in queue"
              />
              {session?.is_paused ? (
                <QueueAction icon={Play} label="Resume" action={() => queueAPI.resume(today)} onSuccess={fetchData} />
              ) : (
                <QueueAction icon={Pause} label="Pause" action={() => queueAPI.pause('Break', today)} onSuccess={fetchData} />
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="text-left py-3 px-2">#</th>
                  <th className="text-left py-3 px-2">Patient</th>
                  <th className="text-left py-3 px-2">Booked Time</th>
                  <th className="text-left py-3 px-2">Status</th>
                  <th className="text-left py-3 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-8 text-slate-500">No patients in queue</td></tr>
                ) : queue.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => { setSelectedPatientId(item.patient_id); loadPatient(item.patient_id, queue); }}
                    className={clsx(
                      'border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer',
                      selectedPatientId === item.patient_id && 'bg-primary-50 dark:bg-primary-950/20'
                    )}
                  >
                    <td className="py-3 px-2 font-bold">{item.queue_number}</td>
                    <td className="py-3 px-2">{item.first_name} {item.last_name}</td>
                    <td className="py-3 px-2">{item.appointment_time?.substring(0, 5)}</td>
                    <td className="py-3 px-2"><Badge variant={item.status === 'in_progress' ? 'info' : 'default'}>{item.status}</Badge></td>
                    <td className="py-3 px-2">
                      <div className="flex gap-1">
                        <button
                          onClick={(e) => handleCompleteAppointment(item, e)}
                          disabled={!canCompleteStatus(item.status) || completingId === item.id}
                          className="p-1.5 rounded-lg bg-secondary-100 text-secondary-600 hover:bg-secondary-200 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={canCompleteStatus(item.status) ? 'Complete' : 'Already completed or unavailable'}
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); queueAPI.skip(item.id, today).then(() => { toast.success('Skipped'); fetchData(); }); }}
                          className="p-1.5 rounded-lg bg-amber-100 text-amber-600 hover:bg-amber-200"
                          title="Skip"
                        >
                          <SkipForward className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      </div>

      <CollectPaymentModal
        isOpen={payModalOpen && !data?.hasActiveReceptionist}
        onClose={() => setPayModalOpen(false)}
        patientId={patientData?.patient?.id}
        appointmentId={patientData?.appointment?.id}
        patientName={patientData?.patient ? `${patientData.patient.first_name} ${patientData.patient.last_name}` : ''}
        role="doctor"
        onCollected={fetchData}
      />
    </DashboardLayout>
  );
}

function QueueAction({ icon: Icon, label, action, onSuccess, primary, disabled, disabledHint }) {
  const [loading, setLoading] = useState(false);
  const handle = async () => {
    if (disabled) {
      if (disabledHint) toast.error(disabledHint);
      return;
    }
    setLoading(true);
    try {
      await action();
      toast.success(`${label} successful`);
      onSuccess?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    } finally {
      setLoading(false);
    }
  };
  return (
    <button
      onClick={handle}
      disabled={loading || disabled}
      title={disabled ? disabledHint : undefined}
      className={`${primary ? 'btn-primary' : 'btn-outline'} flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <Icon className="w-4 h-4" /> {loading ? '...' : label}
    </button>
  );
}

export function DoctorQueuePage() {
  return <DoctorDashboard />;
}

export function DoctorSchedulePage() {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const defaultSchedules = () => days.map((_, i) => ({
    dayOfWeek: i, isWorking: i >= 1 && i <= 6,
    morningStart: '09:00', morningEnd: '13:00',
    lunchStart: '13:00', lunchEnd: '14:00',
    eveningStart: '14:00', eveningEnd: '18:00',
  }));
  const [schedules, setSchedules] = useState(defaultSchedules);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    doctorAPI.getSchedule()
      .then(({ data }) => {
        const rows = data.data || [];
        if (rows.length === 0) return;
        setSchedules(days.map((_, i) => {
          const row = rows.find((r) => r.day_of_week === i);
          if (!row) return defaultSchedules()[i];
          const fmt = (t) => (t ? String(t).substring(0, 5) : '');
          return {
            dayOfWeek: i,
            isWorking: row.is_working,
            morningStart: fmt(row.morning_start) || '09:00',
            morningEnd: fmt(row.morning_end) || '13:00',
            lunchStart: fmt(row.lunch_start) || '13:00',
            lunchEnd: fmt(row.lunch_end) || '14:00',
            eveningStart: fmt(row.evening_start) || '14:00',
            eveningEnd: fmt(row.evening_end) || '18:00',
          };
        }));
      })
      .catch(() => toast.error('Failed to load schedule'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    try {
      await doctorAPI.updateSchedule(schedules);
      toast.success('Schedule saved');
    } catch {
      toast.error('Failed to save schedule');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Schedule Management">
        <div className="space-y-4">{[1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Schedule Management">
      <div className="space-y-4 animate-fade-in">
        {schedules.map((sch, idx) => (
          <div key={sch.dayOfWeek} className="card p-4">
            <div className="flex items-center gap-4 mb-3">
              <input type="checkbox" checked={sch.isWorking} onChange={(e) => {
                const updated = [...schedules]; updated[idx].isWorking = e.target.checked; setSchedules(updated);
              }} />
              <span className="font-medium w-24">{days[sch.dayOfWeek]}</span>
            </div>
            {sch.isWorking && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 ml-8">
                {[['Morning Start', 'morningStart'], ['Morning End', 'morningEnd'], ['Lunch Start', 'lunchStart'], ['Lunch End', 'lunchEnd'],
                  ['Evening Start', 'eveningStart'], ['Evening End', 'eveningEnd']].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-slate-500">{label}</label>
                    <input type="time" value={sch[key]} onChange={(e) => {
                      const updated = [...schedules]; updated[idx][key] = e.target.value; setSchedules(updated);
                    }} className="input-field text-sm" />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <button onClick={handleSave} className="btn-primary">Save Schedule</button>
      </div>
    </DashboardLayout>
  );
}

export function DoctorAnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);

  useEffect(() => {
    setLoading(true);
    doctorAPI.analytics(period)
      .then(({ data: res }) => setData(res.data))
      .catch(() => toast.error('Failed to load analytics'))
      .finally(() => setLoading(false));
  }, [period]);

  const stats = data?.stats || {};
  const chartData = (data?.charts?.dailyAppointments || []).map((row) => ({
    date: format(new Date(row.date), 'EEE'),
    completed: Number(row.completed) || 0,
    cancelled: Number(row.cancelled) || 0,
    total: Number(row.total) || 0,
  }));

  if (loading) {
    return (
      <DashboardLayout title="Analytics">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="card h-28 animate-pulse" />)}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Analytics">
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-4 h-4" /> Performance over the last {period} days
          </p>
          <select
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
            className="input-field w-auto text-sm"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard title="Avg Consultation" value={`${stats.avgConsultationMinutes || 0} min`} icon={Clock} color="primary" />
          <StatCard title="Avg Wait Time" value={`${stats.avgWaitMinutes || 0} min`} icon={Clock} color="amber" />
          <StatCard title="Patient Satisfaction" value={`${stats.patientSatisfaction || 0}/5`} icon={Star} color="secondary" />
          <StatCard title="Repeat Patients" value={`${stats.repeatPatientPercent || 0}%`} icon={Users} color="primary" />
          <StatCard title="No-show Rate" value={`${stats.noShowRate || 0}%`} icon={XCircle} color="rose" />
          <StatCard title="Revenue" value={`₹${Number(stats.monthlyRevenue || 0).toLocaleString('en-IN')}`} icon={DollarSign} color="secondary" />
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <div className="card p-6">
            <h3 className="font-semibold mb-4">Last 7 Days — Appointments</h3>
            {chartData.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">No appointment data yet</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cancelled" name="Cancelled" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="card p-6">
            <h3 className="font-semibold mb-4">Summary</h3>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Completed consultations</dt>
                <dd className="font-semibold">{stats.completedConsultations || 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total appointments</dt>
                <dd className="font-semibold">{stats.totalAppointments || 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Patient reviews</dt>
                <dd className="font-semibold">{stats.totalReviews || 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Repeat visit rate</dt>
                <dd className="font-semibold">{stats.repeatPatientPercent || 0}% of patients returned</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function DoctorReceptionistsPage() {
  const [receptionists, setReceptionists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionKey, setActionKey] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 0 });
  const [form, setForm] = useState({
    email: '', password: '', firstName: '', lastName: '', phone: '',
  });

  const loadReceptionists = (q = search, pageNum = page) => {
    setLoading(true);
    doctorAPI.receptionists({
      q: q.trim() || undefined,
      page: pageNum,
      limit: 15,
    })
      .then(({ data }) => {
        setReceptionists(data.data || []);
        setPagination(data.pagination || { page: pageNum, limit: 15, total: 0, totalPages: 0 });
      })
      .catch(() => toast.error('Failed to load receptionists'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReceptionists(search, page);
  }, [page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadReceptionists(search, 1);
  };

  const reload = () => loadReceptionists(search, page);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await doctorAPI.createReceptionist(form);
      toast.success(`Receptionist added! Login: ${data.data.loginId}`);
      setForm({ email: '', password: '', firstName: '', lastName: '', phone: '' });
      setShowForm(false);
      setPage(1);
      loadReceptionists(search, 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create receptionist');
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (receptionist, type, fn, confirmMsg, successMsg) => {
    if (!window.confirm(confirmMsg)) return;
    const key = `${receptionist.id}-${type}`;
    setActionKey(key);
    try {
      await fn(receptionist.id);
      toast.success(successMsg);
      reload();
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to ${type} receptionist`);
    } finally {
      setActionKey(null);
    }
  };

  const handleActivate = (receptionist) => runAction(
    receptionist,
    'activate',
    doctorAPI.activateReceptionist,
    `Activate ${receptionist.first_name} ${receptionist.last_name}? They will be able to log in again.`,
    'Receptionist activated'
  );

  const handleDeactivate = (receptionist) => runAction(
    receptionist,
    'deactivate',
    doctorAPI.deactivateReceptionist,
    `Set ${receptionist.first_name} ${receptionist.last_name} as inactive? They will not be able to log in.`,
    'Receptionist set to inactive'
  );

  const handleDelete = (receptionist) => runAction(
    receptionist,
    'delete',
    doctorAPI.deleteReceptionist,
    `Permanently delete ${receptionist.first_name} ${receptionist.last_name}? This cannot be undone.`,
    'Receptionist deleted permanently'
  );

  return (
    <DashboardLayout title="Manage Receptionists">
      <div className="space-y-6 animate-fade-in">
        <div className="flex justify-between items-center">
          <p className="text-slate-500">Create receptionists assigned to you. Share their login credentials.</p>
          <button type="button" onClick={() => setShowForm(!showForm)} className="btn-primary flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Receptionist'}
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field flex-1 max-w-md"
            placeholder="Search by name, email, or phone..."
          />
          <button type="submit" className="btn-primary">Search</button>
        </form>

        {showForm && (
          <form onSubmit={handleSubmit} className="card p-6 space-y-4 max-w-2xl">
            <h3 className="font-semibold">New Receptionist</h3>
            <div className="grid md:grid-cols-2 gap-4">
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
              <label className="block text-sm font-medium mb-1.5">Login Email *</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" required />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Initial Password *</label>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-field" required minLength={6} autoComplete="new-password" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Receptionist'}
            </button>
          </form>
        )}

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400">Loading...</div>
          ) : receptionists.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No receptionists yet. Add your first staff member above.</div>
          ) : (
            <>
              <p className="text-sm text-slate-500 px-4 pt-4">
                Showing {pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1}
                –{Math.min(page * pagination.limit, pagination.total)} of {pagination.total} receptionists
              </p>
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <th className="text-left p-4 font-medium">Name</th>
                  <th className="text-left p-4 font-medium">Login Email</th>
                  <th className="text-left p-4 font-medium">Phone</th>
                  <th className="text-left p-4 font-medium">Status</th>
                  <th className="text-right p-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {receptionists.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="p-4 font-medium">{r.first_name} {r.last_name}</td>
                    <td className="p-4 text-slate-600">{r.email}</td>
                    <td className="p-4">{r.phone || '—'}</td>
                    <td className="p-4">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${r.is_active ? 'bg-secondary-100 text-secondary-700' : 'bg-slate-100 text-slate-600'}`}>
                        {r.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleActivate(r)}
                          disabled={r.is_active || actionKey === `${r.id}-activate`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-secondary-100 text-secondary-700 hover:bg-secondary-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Active
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeactivate(r)}
                          disabled={!r.is_active || actionKey === `${r.id}-deactivate`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-amber-100 text-amber-700 hover:bg-amber-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Inactive
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          disabled={actionKey === `${r.id}-delete`}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              page={page}
              totalPages={pagination.totalPages || 1}
              onPageChange={setPage}
            />
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export function DoctorProfilePage() {
  const { user, refreshUser } = useAuth();
  const [bio, setBio] = useState('');
  const [qualification, setQualification] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [signaturePreview, setSignaturePreview] = useState(null);
  const [uploadingSignature, setUploadingSignature] = useState(false);
  const [removingSignature, setRemovingSignature] = useState(false);

  useEffect(() => {
    const profile = user?.profile;
    if (!profile) return;
    setBio(profile.bio || '');
    setQualification(profile.qualification || '');
    setPhone(profile.phone || '');
  }, [user]);

  useEffect(() => {
    let objectUrl;

    const loadSignature = async () => {
      if (!user?.profile?.signature_url) {
        setSignaturePreview(null);
        return;
      }

      try {
        const res = await doctorAPI.getSignatureFile({ responseType: 'blob' });
        objectUrl = URL.createObjectURL(res.data);
        setSignaturePreview(objectUrl);
      } catch {
        setSignaturePreview(null);
      }
    };

    loadSignature();

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.profile?.signature_url]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await doctorAPI.updateProfile({ bio, qualification, phone });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSignatureUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a PNG, JPG, or WEBP image');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Signature image must be 2 MB or smaller');
      return;
    }

    setUploadingSignature(true);
    try {
      await doctorAPI.uploadSignature(file);
      await refreshUser();
      toast.success('Signature uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload signature');
    } finally {
      setUploadingSignature(false);
    }
  };

  const handleSignatureRemove = async () => {
    setRemovingSignature(true);
    try {
      await doctorAPI.deleteSignature();
      await refreshUser();
      setSignaturePreview(null);
      toast.success('Signature removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove signature');
    } finally {
      setRemovingSignature(false);
    }
  };

  return (
    <DashboardLayout title="My Profile">
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        <div className="card p-6">
          <h2 className="text-lg font-semibold mb-1">
            Dr. {user?.profile?.first_name} {user?.profile?.last_name}
          </h2>
          <p className="text-sm text-primary-500 mb-6">
            {user?.profile?.specialization_name || user?.profile?.specialization || 'Doctor'}
          </p>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Description (visible to patients)</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="input-field min-h-[140px]"
                placeholder="Write about your experience, specialties, and how you help patients..."
                maxLength={2000}
              />
              <p className="text-xs text-slate-400 mt-1">This appears on your public doctor profile when patients book appointments.</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Qualifications</label>
              <input
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="input-field"
                placeholder="e.g. MBBS, MD (Cardiology)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
                placeholder="+91-9876543210"
              />
            </div>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        <div className="card p-6">
          <h3 className="text-lg font-semibold mb-1">Prescription Signature</h3>
          <p className="text-sm text-slate-500 mb-4">
            Upload your signature image. It will appear on generated prescription PDFs.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="w-full sm:w-56 h-28 border border-dashed border-slate-300 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden">
              {signaturePreview ? (
                <img
                  src={signaturePreview}
                  alt="Doctor signature preview"
                  className="max-h-full max-w-full object-contain p-2"
                />
              ) : (
                <span className="text-sm text-slate-400 px-4 text-center">No signature uploaded</span>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="btn-secondary cursor-pointer inline-flex items-center gap-2 w-fit">
                <Upload className="w-4 h-4" />
                {uploadingSignature ? 'Uploading...' : 'Upload Signature'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingSignature || removingSignature}
                  onChange={handleSignatureUpload}
                />
              </label>
              {user?.profile?.signature_url && (
                <button
                  type="button"
                  onClick={handleSignatureRemove}
                  disabled={uploadingSignature || removingSignature}
                  className="btn-secondary text-red-600 hover:text-red-700 inline-flex items-center gap-2 w-fit"
                >
                  <Trash2 className="w-4 h-4" />
                  {removingSignature ? 'Removing...' : 'Remove Signature'}
                </button>
              )}
              <p className="text-xs text-slate-400">PNG, JPG, or WEBP up to 2 MB. Use a transparent background for best results.</p>
            </div>
          </div>
        </div>

        <ChangePasswordForm />
      </div>
    </DashboardLayout>
  );
}

export function DoctorPatientsPage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 0 });
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [patientData, setPatientData] = useState(null);
  const [patientLoading, setPatientLoading] = useState(false);

  const loadPatients = (q = search, pageNum = page) => {
    setLoading(true);
    doctorAPI.patients({
      q: q.trim() || undefined,
      page: pageNum,
      limit: 15,
    })
      .then(({ data }) => {
        setPatients(data.data || []);
        setPagination(data.pagination || { page: pageNum, limit: 15, total: 0, totalPages: 0 });
      })
      .catch(() => toast.error('Failed to load patients'))
      .finally(() => setLoading(false));
  };

  const loadPatientDetails = async (patientId) => {
    if (!patientId) {
      setPatientData(null);
      return;
    }
    setPatientLoading(true);
    try {
      const { data } = await doctorAPI.patientHistory(patientId);
      setPatientData({
        patient: data.data.patient,
        history: data.data.history,
        appointment: null,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load patient details');
      setPatientData(null);
    } finally {
      setPatientLoading(false);
    }
  };

  useEffect(() => {
    loadPatients(search, page);
  }, [page]);

  useEffect(() => {
    loadPatientDetails(selectedPatientId);
  }, [selectedPatientId]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setSelectedPatientId(null);
    loadPatients(search, 1);
  };

  const rangeStart = pagination.total === 0 ? 0 : (page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(page * pagination.limit, pagination.total);

  return (
    <DashboardLayout title="My Patients">
      <div className="space-y-6 animate-fade-in">
        <p className="text-slate-500">
          Patients who have booked or visited you. Select a patient to view their profile and medical history.
        </p>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field flex-1"
            placeholder="Search by name, email, or phone..."
          />
          <button type="submit" className="btn-primary">Search</button>
        </form>

        <div className="grid xl:grid-cols-2 gap-6">
          <div>
            {loading ? (
              <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
            ) : patients.length === 0 ? (
              <div className="card p-8 text-center text-slate-500">
                <Users className="w-12 h-12 mx-auto mb-4 text-secondary-300" />
                <p>No patients linked to your appointments yet.</p>
              </div>
            ) : (
              <>
                <p className="text-sm text-slate-500 mb-3">
                  Showing {rangeStart}–{rangeEnd} of {pagination.total} patients
                </p>
                <div className="card overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800">
                        <th className="text-left py-3 px-4">Patient</th>
                        <th className="text-left py-3 px-4">Contact</th>
                        <th className="text-left py-3 px-4">Appointments</th>
                        <th className="text-left py-3 px-4">Last Visit</th>
                        <th className="text-left py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patients.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedPatientId(p.id)}
                          className={`border-b border-slate-50 dark:border-slate-800/50 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                            selectedPatientId === p.id ? 'bg-primary-50 dark:bg-primary-950/20' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-medium">{p.first_name} {p.last_name}</td>
                          <td className="py-3 px-4">
                            <p>{p.email}</p>
                            <p className="text-slate-500">{p.phone}</p>
                          </td>
                          <td className="py-3 px-4">{p.appointment_count}</td>
                          <td className="py-3 px-4">
                            {p.last_visit_date ? format(new Date(p.last_visit_date), 'MMM d, yyyy') : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={p.is_active ? 'success' : 'danger'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={page}
                  totalPages={pagination.totalPages || 1}
                  onPageChange={(nextPage) => {
                    setPage(nextPage);
                    setSelectedPatientId(null);
                  }}
                />
              </>
            )}
          </div>

          <DoctorPatientPanel
            patient={patientData?.patient}
            appointment={patientData?.appointment}
            history={patientData?.history}
            loading={patientLoading && !!selectedPatientId}
            title={selectedPatientId ? 'Patient Details' : 'Select a Patient'}
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
