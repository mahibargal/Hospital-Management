import { Heart } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { appointmentsAPI } from '../../services/api';

export function FavoriteButton({ doctorId, isFavorite, onChange, className, size = 'md' }) {
  const iconSize = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const btnClass = size === 'sm' ? 'p-1.5' : 'p-2';

  const toggle = async (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    try {
      if (isFavorite) {
        await appointmentsAPI.removeFavorite(doctorId);
        toast.success('Removed from favorites');
        onChange?.(false);
      } else {
        await appointmentsAPI.addFavorite(doctorId);
        toast.success('Added to favorites');
        onChange?.(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update favorite');
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={clsx(
        btnClass,
        'rounded-lg transition-colors',
        isFavorite
          ? 'text-rose-500 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30'
          : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800',
        className
      )}
      aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
    >
      <Heart className={clsx(iconSize, isFavorite && 'fill-current')} />
    </button>
  );
}
