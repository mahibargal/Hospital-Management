import { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import toast from 'react-hot-toast';
import { Modal } from '../ui/StatCard';
import { miscAPI } from '../../services/api';

export default function ReviewModal({ appointment, isOpen, onClose, onSubmitted }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setRating(5);
      setComment('');
    }
  }, [isOpen]);

  if (!appointment) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await miscAPI.submitReview({
        doctorId: appointment.doctor_id,
        appointmentId: appointment.id,
        rating,
        comment: comment.trim() || null,
      });
      toast.success('Thank you for your feedback!');
      onSubmitted?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit review');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Rate Dr. ${appointment.doctor_first} ${appointment.doctor_last}`}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="text-sm text-slate-500 mb-2">How was your consultation?</p>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                className="p-1"
                aria-label={`${value} star`}
              >
                <Star
                  className={`w-8 h-8 ${value <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-300'}`}
                />
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1.5">Comments (optional)</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="input-field h-24"
            placeholder="Share your experience..."
          />
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-outline flex-1">Skip</button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? 'Submitting...' : 'Submit Review'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
