import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Star, Clock, Calendar, ArrowLeft } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { format, addDays } from 'date-fns';
import DashboardLayout from '../../components/layout/DashboardLayout';
import { doctorsAPI, appointmentsAPI, queueAPI } from '../../services/api';
import { isSameAppointmentDate, parseAppointmentDate } from '../../utils/appointmentDate';
import { PageLoader } from '../../components/ui/Skeleton';
import { Modal } from '../../components/ui/StatCard';
import { FavoriteButton } from '../../components/doctors/FavoriteButton';
import { useTenantPath } from '../../hooks/useTenantPath';

const SLOT_UNAVAILABLE = {
  booked: 'Already booked by another patient',
  vacation: 'Doctor on vacation or holiday',
  emergency: 'Doctor unavailable (emergency)',
  break: 'Doctor on a scheduled break',
  patientConflict: 'You already have another appointment at this time',
};

function slotTimeToMinutes(time) {
  const [h, m] = String(time).substring(0, 5).split(':').map(Number);
  return h * 60 + m;
}

function appointmentIntervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

export default function DoctorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { slug, tenantPath } = useTenantPath();
  const [doctor, setDoctor] = useState(null);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [slots, setSlots] = useState([]);
  const [dayBlocked, setDayBlocked] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [booking, setBooking] = useState(false);
  const [upcomingAppointments, setUpcomingAppointments] = useState([]);
  const [now, setNow] = useState(() => new Date());
  const [isFavorite, setIsFavorite] = useState(false);

  const loadSlots = useCallback(() => {
    if (!id || !selectedDate) return;
    doctorsAPI.slots(id, selectedDate)
      .then(({ data }) => {
        setSlots(data.data || []);
        setDayBlocked(data.blocked ? (data.reason || 'Doctor unavailable') : null);
      })
      .catch(() => {
        setSlots([]);
        setDayBlocked(null);
      });
  }, [id, selectedDate]);

  const appointmentWithDoctorOnDate = useMemo(() => (
    upcomingAppointments.find(
      (a) => isSameAppointmentDate(a.appointment_date, selectedDate)
        && String(a.doctor_id) === String(id),
    )
  ), [upcomingAppointments, selectedDate, id]);

  const getConflictingAppointmentForSlot = useCallback((slotTime) => {
    if (!doctor || !slotTime) return null;
    const slotStart = slotTimeToMinutes(slotTime);
    const slotEnd = slotStart + (doctor.slot_duration || 15);

    return upcomingAppointments.find((a) => {
      if (!isSameAppointmentDate(a.appointment_date, selectedDate)) return false;
      if (String(a.doctor_id) === String(id)) return false;
      const apptStart = slotTimeToMinutes(a.appointment_time);
      const apptEnd = a.end_time
        ? slotTimeToMinutes(a.end_time)
        : apptStart + 15;
      return appointmentIntervalsOverlap(slotStart, slotEnd, apptStart, apptEnd);
    }) || null;
  }, [upcomingAppointments, selectedDate, id, doctor]);

  const selectedSlotConflict = selectedSlot ? getConflictingAppointmentForSlot(selectedSlot) : null;
  const visibleSlots = useMemo(() => slots.filter((slot) => {
    const slotTime = new Date(`${selectedDate}T${slot.time}:00`);
    return slotTime.getTime() > now.getTime();
  }), [slots, selectedDate, now]);

  const dates = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i));

  useEffect(() => {
    if (!id) return;
    setDoctor(null);
    let cancelled = false;
    doctorsAPI.get(id)
      .then(({ data }) => {
        if (!cancelled) {
          setDoctor(data.data);
          setIsFavorite(!!data.data?.is_favorite);
        }
      })
      .catch(() => {
        if (!cancelled) navigate(tenantPath('/patient/doctors'));
      });
    return () => { cancelled = true; };
  }, [id, slug, navigate, tenantPath]);

  useEffect(() => {
    appointmentsAPI.my({ status: 'upcoming', limit: 50 })
      .then(({ data }) => setUpcomingAppointments(data.data || []))
      .catch(() => setUpcomingAppointments([]));
  }, []);

  useEffect(() => {
    loadSlots();
    const isToday = selectedDate === format(new Date(), 'yyyy-MM-dd');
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
  }, [loadSlots, selectedDate]);

  const handleBook = async () => {
    const slotDateTime = new Date(`${selectedDate}T${selectedSlot}:00`);
    if (slotDateTime.getTime() <= Date.now()) {
      toast.error('Cannot book a time slot before the current time');
      setShowConfirm(false);
      setSelectedSlot(null);
      return;
    }
    setBooking(true);
    try {
      const { data } = await appointmentsAPI.book({
        doctorId: id,
        appointmentDate: selectedDate,
        appointmentTime: selectedSlot + ':00',
      });

      let queueNumber = data.data.queueNumber;
      let initialQueue = null;
      try {
        const { data: liveRes } = await queueAPI.live(selectedDate);
        if (liveRes.data?.queueNumber != null) {
          queueNumber = liveRes.data.queueNumber;
          initialQueue = liveRes.data;
        }
      } catch {
        /* use book response queue number */
      }

      toast.success(
        `Booked! Queue #${queueNumber}. Numbers follow appointment time — yours may shift if someone books an earlier slot.`,
        { duration: 6000 }
      );
      setShowConfirm(false);
      navigate(tenantPath('/patient/queue'), {
        state: { justBooked: true, appointmentDate: selectedDate, initialQueue },
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Booking failed');
      if (err.response?.status === 409) {
        setShowConfirm(false);
        setSelectedSlot(null);
        loadSlots();
      }
    } finally {
      setBooking(false);
    }
  };

  if (!doctor) return <DashboardLayout title="Doctor"><PageLoader /></DashboardLayout>;

  return (
    <DashboardLayout title="Book Appointment">
      <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-primary-500">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        {appointmentWithDoctorOnDate && (
          <div className="card p-4 border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900">
            <p className="text-sm text-amber-800 dark:text-amber-200">
              You already have an appointment with Dr. {appointmentWithDoctorOnDate.doctor_first} {appointmentWithDoctorOnDate.doctor_last} on{' '}
              {format(parseAppointmentDate(appointmentWithDoctorOnDate.appointment_date), 'MMM d')} at{' '}
              {appointmentWithDoctorOnDate.appointment_time?.substring(0, 5)}.
              Only one appointment per doctor per day is allowed —{' '}
              <button
                type="button"
                onClick={() => navigate(tenantPath('/patient/appointments'))}
                className="underline font-medium hover:text-amber-900 dark:hover:text-amber-100"
              >
                cancel it in Appointments
              </button>
              {' '}or choose another date. You can still book other doctors on the same day at different times.
            </p>
          </div>
        )}

        {!appointmentWithDoctorOnDate && upcomingAppointments.some(
          (a) => isSameAppointmentDate(a.appointment_date, selectedDate) && String(a.doctor_id) !== String(id),
        ) && (
          <div className="card p-4 border-slate-200 bg-slate-50 dark:bg-slate-900/40 dark:border-slate-700">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You have other appointments on this date. Times that overlap with them cannot be booked.
            </p>
          </div>
        )}

        <div className="card p-8">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-3xl font-bold">
              {doctor.first_name[0]}{doctor.last_name[0]}
            </div>
            <div className="flex-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold">Dr. {doctor.first_name} {doctor.last_name}</h1>
                  <p className="text-primary-500 font-medium">{doctor.specialization}</p>
                </div>
                <FavoriteButton
                  doctorId={doctor.id}
                  isFavorite={isFavorite}
                  onChange={setIsFavorite}
                />
              </div>
              <div className="flex items-center gap-4 mt-2 text-sm text-slate-500">
                <span className="flex items-center gap-1"><Star className="w-4 h-4 text-amber-400 fill-amber-400" /> {doctor.rating} ({doctor.total_reviews})</span>
                <span>{doctor.experience_years}+ years</span>
                <span className="font-semibold text-secondary-600">₹{doctor.consultation_fee}</span>
              </div>
            </div>
          </div>
        </div>

        {(doctor.bio || doctor.qualification) && (
          <div className="card p-6">
            <h3 className="font-semibold mb-3">About the Doctor</h3>
            <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
              {doctor.bio || doctor.qualification}
            </p>
            {doctor.qualification && doctor.bio && (
              <p className="text-sm text-slate-500 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                Qualifications: {doctor.qualification}
              </p>
            )}
          </div>
        )}

        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2"><Calendar className="w-5 h-5" /> Select Date</h3>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {dates.map((d) => {
              const dateStr = format(d, 'yyyy-MM-dd');
              return (
                <button
                  key={dateStr}
                  onClick={() => { setSelectedDate(dateStr); setSelectedSlot(null); }}
                  className={`flex-shrink-0 px-4 py-3 rounded-xl text-center min-w-[80px] transition-all ${
                    selectedDate === dateStr ? 'bg-primary-500 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200'
                  }`}
                >
                  <p className="text-xs opacity-70">{format(d, 'EEE')}</p>
                  <p className="font-bold">{format(d, 'd')}</p>
                  <p className="text-xs opacity-70">{format(d, 'MMM')}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2"><Clock className="w-5 h-5" /> Time Slots</h3>
          {dayBlocked ? (
            <p className="text-slate-500 text-center py-8">{dayBlocked}</p>
          ) : visibleSlots.length === 0 ? (
            <p className="text-slate-500 text-center py-8">No slots available for this date</p>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {visibleSlots.map((slot) => {
                const isUnavailable = slot.available === false;
                const slotConflict = getConflictingAppointmentForSlot(slot.time);
                const isPatientConflict = !!slotConflict;
                const disabled = !!appointmentWithDoctorOnDate || isPatientConflict || isUnavailable;

                return (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={disabled}
                    title={
                      isUnavailable
                        ? (SLOT_UNAVAILABLE[slot.reason] || 'Unavailable')
                        : isPatientConflict
                          ? SLOT_UNAVAILABLE.patientConflict
                          : undefined
                    }
                    aria-label={isUnavailable ? `${slot.time} — ${SLOT_UNAVAILABLE[slot.reason] || 'unavailable'}` : `${slot.time} — available`}
                    onClick={() => {
                      if (disabled) return;
                      setSelectedSlot(slot.time);
                      setShowConfirm(true);
                    }}
                    className={clsx(
                      'py-2.5 rounded-xl text-sm font-medium transition-all relative',
                      isUnavailable && 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed line-through decoration-slate-400/70',
                      !isUnavailable && isPatientConflict && 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 cursor-not-allowed',
                      !isUnavailable && !isPatientConflict && disabled && 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800',
                      !isUnavailable && !isPatientConflict && !disabled && selectedSlot === slot.time && 'bg-primary-500 text-white',
                      !isUnavailable && !isPatientConflict && !disabled && selectedSlot !== slot.time && 'bg-slate-100 dark:bg-slate-800 hover:bg-primary-100 dark:hover:bg-primary-900',
                    )}
                  >
                    {slot.time}
                  </button>
                );
              })}
            </div>
          )}
          {visibleSlots.some((s) => s.available === false && s.reason === 'booked') && (
            <p className="text-xs text-slate-400 mt-3 text-center">
              Crossed-out times are already taken by other patients
            </p>
          )}
          {visibleSlots.some((s) => s.available === false && s.reason && s.reason !== 'booked') && (
            <p className="text-xs text-slate-400 mt-3 text-center">
              Some times are blocked because the doctor is on time off or a break
            </p>
          )}
        </div>

        <Modal isOpen={showConfirm} onClose={() => setShowConfirm(false)} title="Confirm Appointment">
          <div className="space-y-4">
            <p>Book appointment with <strong>Dr. {doctor.first_name} {doctor.last_name}</strong></p>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 space-y-2 text-sm">
              <p><span className="text-slate-500">Date:</span> {format(new Date(selectedDate), 'MMMM d, yyyy')}</p>
              <p><span className="text-slate-500">Time:</span> {selectedSlot}</p>
              <p><span className="text-slate-500">Fee:</span> ₹{doctor.consultation_fee}</p>
            </div>
            <p className="text-xs text-slate-500">
              Queue order follows appointment time, not booking order. Your queue number may change if someone books an earlier slot — check Live Queue for updates.
            </p>
            {selectedSlotConflict && (
              <p className="text-sm text-amber-700 dark:text-amber-300">
                You already have an appointment with Dr. {selectedSlotConflict.doctor_first} {selectedSlotConflict.doctor_last} at{' '}
                {selectedSlotConflict.appointment_time?.substring(0, 5)} on this date.
              </p>
            )}
            <div className="flex gap-3">
              <button onClick={() => setShowConfirm(false)} className="btn-outline flex-1">Cancel</button>
              <button
                onClick={handleBook}
                disabled={booking || !!appointmentWithDoctorOnDate || !!selectedSlotConflict}
                className="btn-primary flex-1"
              >
                {booking ? 'Booking...' : 'Confirm Booking'}
              </button>
            </div>
          </div>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
