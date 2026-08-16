import { useState, useEffect, useMemo } from 'react';
import { format, addMonths, parseISO } from 'date-fns';
import { CalendarOff, Trash2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { doctorAPI } from '../../services/api';

const BREAK_TYPES = [
  { value: 'vacation', label: 'Vacation' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'lunch', label: 'Lunch break' },
  { value: 'tea', label: 'Tea break' },
  { value: 'emergency', label: 'Emergency / unavailability' },
];

const FULL_DAY_TYPES = new Set(['vacation', 'holiday']);

const TYPE_LABELS = Object.fromEntries(BREAK_TYPES.map((t) => [t.value, t.label]));

function defaultForm() {
  const today = format(new Date(), 'yyyy-MM-dd');
  return {
    breakType: 'vacation',
    startDate: today,
    endDate: today,
    startTime: '09:00',
    endTime: '10:00',
    reason: '',
  };
}

export default function DoctorBreaksPage() {
  const [breaks, setBreaks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [showForm, setShowForm] = useState(false);

  const range = useMemo(() => {
    const from = format(new Date(), 'yyyy-MM-dd');
    const to = format(addMonths(new Date(), 6), 'yyyy-MM-dd');
    return { from, to };
  }, []);

  const loadBreaks = () => {
    setLoading(true);
    doctorAPI.getBreaks(range)
      .then(({ data }) => setBreaks(data.data || []))
      .catch(() => toast.error('Failed to load time off'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBreaks();
  }, [range.from, range.to]);

  const isFullDay = FULL_DAY_TYPES.has(form.breakType);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        breakType: form.breakType,
        startDate: form.startDate,
        endDate: isFullDay ? form.endDate : form.startDate,
        reason: form.reason.trim() || undefined,
      };
      if (!isFullDay) {
        payload.startTime = form.startTime;
        payload.endTime = form.endTime;
      }
      await doctorAPI.createBreak(payload);
      toast.success('Time off added');
      setForm(defaultForm());
      setShowForm(false);
      loadBreaks();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add time off');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this time off block?')) return;
    try {
      await doctorAPI.deleteBreak(id);
      toast.success('Time off removed');
      setBreaks((prev) => prev.filter((b) => b.id !== id));
    } catch {
      toast.error('Failed to remove time off');
    }
  };

  const formatBreakRange = (br) => {
    const start = parseISO(br.start_datetime);
    const end = parseISO(br.end_datetime);
    if (FULL_DAY_TYPES.has(br.break_type)) {
      const startDay = format(start, 'MMM d, yyyy');
      const endDay = format(end, 'MMM d, yyyy');
      return startDay === endDay ? startDay : `${startDay} – ${endDay}`;
    }
    return `${format(start, 'MMM d, yyyy HH:mm')} – ${format(end, 'HH:mm')}`;
  };

  const upcomingBreaks = breaks.filter((b) => new Date(b.end_datetime) >= new Date());

  return (
    <DashboardLayout title="Time Off">
      <div className="space-y-6 animate-fade-in max-w-3xl">
        <div className="card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold flex items-center gap-2">
                <CalendarOff className="w-5 h-5 text-primary-500" />
                Block appointments
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Add vacation, holidays, or partial breaks. Patients cannot book overlapping slots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="btn-primary flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              {showForm ? 'Cancel' : 'Add time off'}
            </button>
          </div>

          {showForm && (
            <form onSubmit={handleSubmit} className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div>
                <label className="text-sm text-slate-500">Type</label>
                <select
                  value={form.breakType}
                  onChange={(e) => setForm({ ...form, breakType: e.target.value })}
                  className="input-field mt-1"
                >
                  {BREAK_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-slate-500">{isFullDay ? 'Start date' : 'Date'}</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value, endDate: e.target.value })}
                    className="input-field mt-1"
                  />
                </div>
                {isFullDay && (
                  <div>
                    <label className="text-sm text-slate-500">End date</label>
                    <input
                      type="date"
                      required
                      min={form.startDate}
                      value={form.endDate}
                      onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                      className="input-field mt-1"
                    />
                  </div>
                )}
                {!isFullDay && (
                  <>
                    <div>
                      <label className="text-sm text-slate-500">Start time</label>
                      <input
                        type="time"
                        required
                        value={form.startTime}
                        onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                        className="input-field mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-slate-500">End time</label>
                      <input
                        type="time"
                        required
                        value={form.endTime}
                        onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                        className="input-field mt-1"
                      />
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="text-sm text-slate-500">Reason (optional)</label>
                <input
                  type="text"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="e.g. Family vacation"
                  className="input-field mt-1"
                />
              </div>

              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : 'Save time off'}
              </button>
            </form>
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-semibold mb-4">Upcoming & active blocks</h3>
          {loading ? (
            <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-14 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />)}</div>
          ) : upcomingBreaks.length === 0 ? (
            <p className="text-sm text-slate-500">No time off scheduled. Your full schedule remains bookable.</p>
          ) : (
            <ul className="space-y-3">
              {upcomingBreaks.map((br) => (
                <li
                  key={br.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                >
                  <div>
                    <p className="font-medium">{TYPE_LABELS[br.break_type] || br.break_type}</p>
                    <p className="text-sm text-slate-500">{formatBreakRange(br)}</p>
                    {br.reason && <p className="text-sm text-slate-400 mt-1">{br.reason}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(br.id)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
