import { useEffect } from 'react';
import { handleQueueTurnAlert, requestNotificationPermission } from '../../utils/queueAlertFeedback';
import { queueSubscribe, registerQueueHandler } from '../../services/queueWebSocket';

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Registers turn-alert handling on the shared queue WebSocket (no separate connection). */
export default function QueueTurnAlertListener() {
  useEffect(() => {
    requestNotificationPermission();

    const unsubscribe = queueSubscribe({ channel: 'queue', date: localToday() });
    const removeHandler = registerQueueHandler((msg) => {
      if (msg.type === 'queue:turn_alert') {
        handleQueueTurnAlert(msg.alert);
      }
    });

    return () => {
      unsubscribe();
      removeHandler();
    };
  }, []);

  return null;
}
