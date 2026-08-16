import { useState, useEffect, useCallback } from 'react';
import { Clock, User, RefreshCw, Wifi, WifiOff, TrendingUp, TrendingDown, CalendarClock, Info, X } from 'lucide-react';
import clsx from 'clsx';
import { queueAPI } from '../../services/api';
import { useQueueSocket } from '../../hooks/useQueueSocket';
import CancelAppointmentModal from '../appointments/CancelAppointmentModal';
import { format } from 'date-fns';
import { parseAppointmentDate, appointmentDateStr, localTodayStr } from '../../utils/appointmentDate';

export default function LiveQueueWidget({
  autoRefresh = true,
  interval = 30000,
  onCancelled,
  justBooked = false,
  initialQueue = null,
  date: dateProp,
}) {
  const [queue, setQueue] = useState(initialQueue);
  const [loading, setLoading] = useState(!initialQueue);
  const [refreshing, setRefreshing] = useState(false);
  const [showBookedHint, setShowBookedHint] = useState(justBooked);
  const [showCancel, setShowCancel] = useState(false);
  const today = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const sessionDate = dateProp || today;

  const fetchQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    const startedAt = Date.now();
    try {
      const { data } = await queueAPI.live(sessionDate);
      setQueue(data.data);
    } catch {
      setQueue(null);
    } finally {
      if (silent) {
        const elapsed = Date.now() - startedAt;
        const minSpinMs = 600;
        if (elapsed < minSpinMs) {
          await new Promise((resolve) => setTimeout(resolve, minSpinMs - elapsed));
        }
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [sessionDate]);

  const handleRefresh = () => {
    if (refreshing) return;
    fetchQueue(true);
  };

  const handlePatientUpdate = useCallback((data) => {
    setQueue(data ?? null);
    setLoading(false);
  }, []);

  const { connected } = useQueueSocket({
    channel: 'queue',
    date: sessionDate,
    onPatientUpdate: handlePatientUpdate,
  });

  useEffect(() => {
    if (justBooked) setShowBookedHint(true);
  }, [justBooked]);

  useEffect(() => {
    if (initialQueue) {
      setQueue(initialQueue);
      setLoading(false);
    }
  }, [initialQueue]);

  useEffect(() => {
    fetchQueue(!!initialQueue);
    if (!autoRefresh || connected) return;
    const timer = setInterval(() => fetchQueue(true), interval);
    return () => clearInterval(timer);
  }, [autoRefresh, interval, connected, fetchQueue, sessionDate]);

  if (loading) {
    return (
      <div className="card p-6 animate-pulse">
        <div className="h-48 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      </div>
    );
  }

  if (!queue) {
    return (
      <div className="card p-8 text-center">
        <Clock className="w-12 h-12 text-slate-300 mx-auto mb-4" />
        <p className="text-slate-500">No active queue for today</p>
        <p className="text-sm text-slate-400 mt-1">Your queue status may have changed — check Appointments or book again</p>
      </div>
    );
  }

  const progress = queue.progress || 0;
  const visitStyles = {
    delayed: {
      container: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900',
      icon: 'text-amber-600',
      badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
      label: 'Delayed',
    },
    early: {
      container: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900',
      icon: 'text-emerald-600',
      badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
      label: 'Earlier visit possible',
    },
    paused: {
      container: 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700',
      icon: 'text-slate-500',
      badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      label: 'Paused',
    },
    on_time: {
      container: 'bg-primary-50 dark:bg-primary-950/30 border-primary-200 dark:border-primary-900',
      icon: 'text-primary-600',
      badge: 'bg-primary-100 text-primary-800 dark:bg-primary-900/50 dark:text-primary-200',
      label: 'On schedule',
    },
  };
  const timingStyle = visitStyles[queue.visitTiming] || visitStyles.on_time;
  const appointmentDateValue = queue.appointmentDate || sessionDate;
  const appointmentDay = parseAppointmentDate(appointmentDateValue);
  const appointmentDateLabel = Number.isNaN(appointmentDay.getTime())
    ? '--'
    : format(appointmentDay, 'EEE, MMM d');
  const appointmentDateLongLabel = Number.isNaN(appointmentDay.getTime())
    ? '--'
    : format(appointmentDay, 'EEEE, MMM d');
  const isTodaySession = appointmentDateStr(appointmentDateValue) === localTodayStr();
  const bookedTimeLabel = queue.scheduledSlotTime
    ? format(new Date(queue.scheduledSlotTime), 'h:mm a')
    : queue.appointmentTime?.substring(0, 5) || '--';
  const recommendedReachLabel = queue.recommendedReachTime
    ? format(new Date(queue.recommendedReachTime), 'h:mm a')
    : '--';

  return (
    <div className="space-y-4 animate-slide-up">
      {showBookedHint && (
        <div className="flex gap-3 p-4 rounded-xl text-sm border bg-primary-50 dark:bg-primary-950/30 border-primary-200 dark:border-primary-900 text-primary-900 dark:text-primary-100">
          <Info className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-medium">Appointment confirmed</p>
            <p className="mt-1 text-primary-800/90 dark:text-primary-200/90">
              Queue numbers follow appointment time. If someone books an earlier slot, your position may move — this page updates live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBookedHint(false)}
            className="p-1 rounded-lg hover:bg-primary-100 dark:hover:bg-primary-900/50 shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

    <div className={clsx('card overflow-hidden transition-opacity duration-200', refreshing && 'opacity-90')}>
      <div className="bg-gradient-to-r from-primary-500 to-primary-600 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <p className="text-primary-100 text-sm">
                {isTodaySession ? "Today's Queue" : `Queue · ${appointmentDateLongLabel}`}
              </p>
              {refreshing ? (
                <span className="flex items-center gap-1 text-xs bg-white/20 px-2 py-0.5 rounded-full">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Updating
                </span>
              ) : connected ? (
                <span className="flex items-center gap-1 text-xs bg-white/20 px-2 py-0.5 rounded-full">
                  <Wifi className="w-3 h-3" /> Live
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs bg-white/20 px-2 py-0.5 rounded-full">
                  <WifiOff className="w-3 h-3" /> Polling
                </span>
              )}
            </div>
            <h3 className="text-xl font-bold">{queue.doctorName}</h3>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label={refreshing ? 'Refreshing queue' : 'Refresh queue'}
            aria-busy={refreshing}
            className={clsx(
              'p-2 rounded-xl bg-white/20 hover:bg-white/30 transition-colors disabled:cursor-wait',
              refreshing && 'bg-white/30',
            )}
          >
            <RefreshCw className={clsx('w-5 h-5', refreshing && 'animate-spin')} />
          </button>
        </div>

        {queue.isPaused && (
          <div className="bg-amber-500/90 rounded-xl px-4 py-2 text-sm font-medium mb-4">
            Queue is paused by doctor
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white/10 rounded-xl p-4">
            <p className="text-primary-100 text-xs mb-1">Current Serving</p>
            <p className="text-2xl font-bold">#{queue.currentServing || 0}</p>
          </div>
          <div className="bg-white/10 rounded-xl p-4">
            <p className="text-primary-100 text-xs mb-1">Your Queue</p>
            <p className="text-2xl font-bold">#{queue.queueNumber}</p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span className="text-slate-500">Progress</span>
            <span className="font-medium">{progress}%</span>
          </div>
          <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-500 to-secondary-500 rounded-full transition-all duration-1000"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <Clock className="w-8 h-8 text-primary-500" />
            <div>
              <p className="text-xs text-slate-500">
                {queue.patientsAhead === 0 ? 'Time Until Appointment' : 'Estimated Wait'}
              </p>
              <p className="font-bold text-lg">{queue.estimatedWaitMinutes} min</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <User className="w-8 h-8 text-secondary-500" />
            <div>
              <p className="text-xs text-slate-500">
                {queue.patientsAhead === 0 ? 'Appointment Time' : 'Expected Time'}
              </p>
              <p className="font-bold text-lg">
                {queue.expectedTime
                  ? format(new Date(queue.expectedTime), 'h:mm a')
                  : queue.appointmentTime?.substring(0, 5) || '--'}
              </p>
              <p className="text-xs text-slate-500">{appointmentDateLabel}</p>
            </div>
          </div>
        </div>

        <div className={clsx('rounded-xl border p-4', timingStyle.container)}>
          <div className="flex items-start gap-3">
            {queue.visitTiming === 'delayed' ? (
              <TrendingUp className={clsx('w-6 h-6 mt-0.5 shrink-0', timingStyle.icon)} />
            ) : queue.visitTiming === 'early' ? (
              <TrendingDown className={clsx('w-6 h-6 mt-0.5 shrink-0', timingStyle.icon)} />
            ) : (
              <CalendarClock className={clsx('w-6 h-6 mt-0.5 shrink-0', timingStyle.icon)} />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">When to reach</p>
                <span className={clsx('text-xs font-medium px-2 py-0.5 rounded-full', timingStyle.badge)}>
                  {timingStyle.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <p className="text-xs text-slate-500">Booked slot</p>
                  <p className="font-semibold">{bookedTimeLabel}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{appointmentDateLabel}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Suggested reach by</p>
                  <p className="font-semibold">{recommendedReachLabel}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {queue.timingMessage || 'Reach by your booked appointment time.'}
              </p>
              {queue.slotDeltaMinutes > 5 && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
                  Queue impact: ~{queue.slotDeltaMinutes} min later than your booked time
                </p>
              )}
              {queue.queueDeltaMinutes < -5 && queue.visitTiming === 'early' && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-2">
                  Based on {queue.patientsAhead} patient{queue.patientsAhead === 1 ? '' : 's'} ahead, you may arrive ~{Math.abs(queue.queueDeltaMinutes)} min earlier
                </p>
              )}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 text-center">
          {connected ? 'Real-time updates via WebSocket' : `Auto-refreshes every ${interval / 1000}s`}
          {' • '}
          {queue.patientsAhead === 0
            ? 'No patients ahead — waiting for your scheduled slot'
            : `${queue.patientsAhead} patients ahead of you`}
        </p>

        {queue.status !== 'in_progress' && (
          <button
            onClick={() => setShowCancel(true)}
            className="w-full text-sm text-rose-500 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 py-2.5 rounded-xl transition-colors"
          >
            Remove Appointment
          </button>
        )}
      </div>

      <CancelAppointmentModal
        appointment={queue ? {
          id: queue.appointmentId,
          doctor_first: queue.doctorFirst,
          doctor_last: queue.doctorLast,
          appointment_date: queue.appointmentDate,
          appointment_time: queue.appointmentTime,
        } : null}
        isOpen={showCancel}
        onClose={() => setShowCancel(false)}
        onCancelled={() => {
          setShowCancel(false);
          fetchQueue();
          onCancelled?.();
        }}
      />
    </div>
    </div>
  );
}
