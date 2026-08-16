import { useState, useEffect } from 'react';
import { Heart, Sparkles, Star } from 'lucide-react';
import { format } from 'date-fns';
import { Modal } from '../ui/StatCard';
import { appointmentsAPI } from '../../services/api';
import { hasSeenCompletionGreeting, markCompletionGreetingShown } from '../../utils/completionGreeting';
import ReviewModal from './ReviewModal';

export default function CompletionGreeting() {
  const [appointment, setAppointment] = useState(null);
  const [open, setOpen] = useState(false);
  const [showReview, setShowReview] = useState(false);

  useEffect(() => {
    let cancelled = false;

    appointmentsAPI.recentCompletion()
      .then(({ data }) => {
        if (cancelled) return;
        const completed = data.data;
        if (!completed?.id || hasSeenCompletionGreeting(completed.id)) return;
        setAppointment(completed);
        setOpen(true);
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, []);

  const handleClose = () => {
    if (appointment?.id) markCompletionGreetingShown(appointment.id);
    setOpen(false);
  };

  if (!appointment) return null;

  const doctorName = `Dr. ${appointment.doctor_first} ${appointment.doctor_last}`;
  const visitTime = appointment.appointment_time?.substring(0, 5);

  return (
    <>
      <Modal isOpen={open} onClose={handleClose} title="" size="sm">
      <div className="text-center -mt-2">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center mb-5 shadow-lg shadow-emerald-500/20">
          <Heart className="w-8 h-8 text-white fill-white/30" />
        </div>

        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
          Take care & get well soon!
        </h2>

        <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-1">
          Your consultation with {doctorName} is complete.
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          {format(new Date(appointment.appointment_date), 'EEEE, MMMM d')}
          {visitTime ? ` at ${visitTime}` : ''}
        </p>

        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 rounded-xl px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2 text-left mb-6">
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
          <span>
            We wish you a speedy recovery. Follow your doctor&apos;s advice, stay hydrated, and rest well.
          </span>
        </div>

        <button
          onClick={handleClose}
          className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-medium py-3 rounded-xl transition-colors mb-3"
        >
          Thank you
        </button>

        {!appointment.has_review && (
          <button
            onClick={() => { setOpen(false); setShowReview(true); }}
            className="w-full btn-outline flex items-center justify-center gap-2"
          >
            <Star className="w-4 h-4 text-amber-400" /> Rate your visit
          </button>
        )}
      </div>
    </Modal>
    <ReviewModal
      appointment={appointment}
      isOpen={showReview}
      onClose={() => {
        setShowReview(false);
        if (appointment?.id) markCompletionGreetingShown(appointment.id);
      }}
      onSubmitted={() => {
        if (appointment?.id) markCompletionGreetingShown(appointment.id);
        setShowReview(false);
      }}
    />
    </>
  );
}
