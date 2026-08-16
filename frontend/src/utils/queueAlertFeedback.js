import toast from 'react-hot-toast';

const DEDUP_MS = 15000;
const recentAlerts = new Map();

const ALERT_LABELS = {
  0: 'your-turn',
  1: 'one-left',
  2: 'two-left',
  3: 'three-left',
};

export function playQueueAlertSound(patientsAhead) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const pattern = patientsAhead === 0
      ? [{ freq: 880, dur: 0.15 }, { freq: 1100, dur: 0.15 }, { freq: 1320, dur: 0.25 }]
      : [{ freq: 660, dur: 0.12 }, { freq: 880, dur: 0.18 }];

    let start = ctx.currentTime;
    for (const { freq, dur } of pattern) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
      start += dur + 0.05;
    }
    setTimeout(() => ctx.close(), 1200);
  } catch {
    // ignore autoplay restrictions
  }
}

export function vibrateForQueueAlert(patientsAhead) {
  if (!navigator.vibrate) return;
  if (patientsAhead === 0) {
    navigator.vibrate([400, 120, 400, 120, 600]);
  } else if (patientsAhead === 1) {
    navigator.vibrate([250, 100, 250]);
  } else {
    navigator.vibrate([180, 80, 180]);
  }
}

export function showBrowserNotification(alert) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(alert.title, {
      body: alert.message,
      tag: `queue-alert-${ALERT_LABELS[alert.patientsAhead] || alert.patientsAhead}`,
      requireInteraction: alert.patientsAhead === 0,
    });
  } catch {
    // ignore
  }
}

function alertKey(alert) {
  return `${alert.appointmentId ?? alert.patientId ?? alert.queueNumber}-${alert.patientsAhead}`;
}

function shouldSkipDuplicateAlert(alert) {
  const key = alertKey(alert);
  const now = Date.now();
  const lastShown = recentAlerts.get(key);
  if (lastShown && now - lastShown < DEDUP_MS) return true;

  recentAlerts.set(key, now);
  for (const [storedKey, timestamp] of recentAlerts.entries()) {
    if (now - timestamp > DEDUP_MS) recentAlerts.delete(storedKey);
  }
  return false;
}

export function showQueueTurnToast(alert) {
  const isTurn = alert.patientsAhead === 0;
  const text = `${alert.title} — ${alert.message}`;
  const toastId = `queue-turn-${alertKey(alert)}`;

  if (isTurn) {
    toast.success(text, {
      id: toastId,
      duration: 10000,
      style: {
        background: '#059669',
        color: '#fff',
        fontWeight: 600,
        maxWidth: '420px',
      },
      iconTheme: { primary: '#fff', secondary: '#059669' },
    });
  } else {
    toast(text, {
      id: toastId,
      duration: 7000,
      style: { maxWidth: '420px' },
      icon: '⏳',
    });
  }
}

export function handleQueueTurnAlert(alert) {
  if (!alert || shouldSkipDuplicateAlert(alert)) return;
  playQueueAlertSound(alert.patientsAhead ?? 3);
  vibrateForQueueAlert(alert.patientsAhead ?? 3);
  showQueueTurnToast(alert);
  showBrowserNotification(alert);
}

export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}
