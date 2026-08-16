import { useState, useEffect } from 'react';
import { Calendar, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { format, addDays } from 'date-fns';
import { Modal } from '../ui/StatCard';
import { appointmentsAPI, doctorsAPI } from '../../services/api';

function toTimeStr(value) {
  if (!value) return '';
  return String(value).substring(0, 5);
}

const SLOT_UNAVAILABLE = {
  booked: 'Already booked',
  vacation: 'Doctor on vacation or holiday',
  emergency: 'Doctor unavailable (emergency)',
  break: 'Doctor on a scheduled break',
};

export default function RescheduleAppointmentModal({ appointment, isOpen, onClose, onRescheduled }) {
  const [selectedDate, setSelectedDate] = useState('');
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [dayBlocked, setDayBlocked] = useState(null);

  const dates = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i));

  useEffect(() => {
    if (!isOpen || !appointment) {
      setSelectedDate('');
      setSlots([]);
      setSelectedSlot(null);
      return;
    }
    const initial = String(appointment.appointment_date).substring(0, 10);
    setSelectedDate(initial);
  }, [isOpen, appointment]);

  useEffect(() => {
    if (!isOpen || !appointment?.doctor_id || !selectedDate) return;
    setLoadingSlots(true);
    doctorsAPI.slots(appointment.doctor_id, selectedDate)
      .then(({ data }) => {
        setSlots(data.data || []);
        setDayBlocked(data.blocked ? (data.reason || 'Doctor unavailable') : null);
      })
      .catch(() => {
        setSlots([]);
        setDayBlocked(null);
      })
      .finally(() => setLoadingSlots(false));
  }, [isOpen, appointment?.doctor_id, selectedDate]);

  if (!appointment) return null;

  const handleSubmit = async () => {
    if (!selectedSlot) {
      toast.error('Please select a time slot');
      return;
    }
    setLoading(true);
    try {
      await appointmentsAPI.reschedule(appointment.id, {
        appointmentDate: selectedDate,
        appointmentTime: selectedSlot,
      });
      toast.success('Appointment rescheduled');
      onRescheduled?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reschedule');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Reschedule Appointment" size="md">
      <p className="text-sm text-slate-500 mb-4">
        Dr. {appointment.doctor_first} {appointment.doctor_last} — pick a new date and time.
      </p>

      <div className="mb-4">
        <p className="text-sm font-medium mb-2 flex items-center gap-1">
          <Calendar className="w-4 h-4" /> Select date
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {dates.map((d) => {
            const value = format(d, 'yyyy-MM-dd');
            return (
              <button
                key={value}
                type="button"
                onClick={() => { setSelectedDate(value); setSelectedSlot(null); }}
                className={`shrink-0 px-3 py-2 rounded-xl text-sm font-medium ${
                  selectedDate === value ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {format(d, 'EEE d')}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-6">
        <p className="text-sm font-medium mb-2 flex items-center gap-1">
          <Clock className="w-4 h-4" /> Available slots
        </p>
        {loadingSlots ? (
          <div className="h-16 card animate-pulse" />
        ) : dayBlocked ? (
          <p className="text-sm text-slate-500">{dayBlocked}</p>
        ) : slots.length === 0 ? (
          <p className="text-sm text-slate-500">No slots available on this date.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
            {slots.map((slot) => (
              <button
                key={slot.time}
                type="button"
                disabled={!slot.available}
                title={!slot.available ? (SLOT_UNAVAILABLE[slot.reason] || 'Unavailable') : undefined}
                onClick={() => setSelectedSlot(slot.time)}
                className={`py-2 rounded-lg text-sm font-medium ${
                  selectedSlot === slot.time
                    ? 'bg-primary-500 text-white'
                    : slot.available
                      ? 'bg-slate-100 dark:bg-slate-800 hover:bg-primary-50'
                      : 'bg-slate-50 text-slate-400 cursor-not-allowed line-through'
                }`}
              >
                {toTimeStr(slot.time)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-3">
        <button type="button" onClick={onClose} className="btn-outline flex-1">Cancel</button>
        <button type="button" onClick={handleSubmit} disabled={loading || !selectedSlot} className="btn-primary flex-1">
          {loading ? 'Saving...' : 'Confirm Reschedule'}
        </button>
      </div>
    </Modal>
  );
}
