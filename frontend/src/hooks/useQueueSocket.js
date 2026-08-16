import { useEffect, useRef, useState } from 'react';
import { onQueueConnectionChange, queueSubscribe, registerQueueHandler } from '../services/queueWebSocket';

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useQueueSocket({ channel = 'queue', doctorId, date, enabled = true, onDoctorUpdate, onPatientUpdate, onTurnAlert }) {
  const [connected, setConnected] = useState(false);
  const sessionDate = date || localToday();
  const onDoctorUpdateRef = useRef(onDoctorUpdate);
  const onPatientUpdateRef = useRef(onPatientUpdate);
  const onTurnAlertRef = useRef(onTurnAlert);

  onDoctorUpdateRef.current = onDoctorUpdate;
  onPatientUpdateRef.current = onPatientUpdate;
  onTurnAlertRef.current = onTurnAlert;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return undefined;
    }

    const unsubscribe = queueSubscribe({ channel, doctorId, date: sessionDate });
    const removeHandler = registerQueueHandler((msg) => {
      if (msg.type === 'queue:doctor' && onDoctorUpdateRef.current) {
        onDoctorUpdateRef.current(msg.data);
      }
      if (msg.type === 'queue:patient' && onPatientUpdateRef.current) {
        onPatientUpdateRef.current(msg.data ?? null);
      }
      if (msg.type === 'queue:turn_alert' && onTurnAlertRef.current) {
        onTurnAlertRef.current(msg.alert);
      }
    });
    const removeConnectionListener = onQueueConnectionChange(setConnected);

    return () => {
      unsubscribe();
      removeHandler();
      removeConnectionListener();
    };
  }, [enabled, channel, doctorId, sessionDate]);

  return { connected };
}
