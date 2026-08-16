import clsx from 'clsx';

export function StatCard({ title, value, icon: Icon, trend, color = 'primary', loading }) {
  const colors = {
    primary: 'bg-primary-50 dark:bg-primary-950 text-primary-600',
    secondary: 'bg-secondary-50 dark:bg-secondary-950 text-secondary-600',
    amber: 'bg-amber-50 dark:bg-amber-950 text-amber-600',
    rose: 'bg-rose-50 dark:bg-rose-950 text-rose-600',
  };

  if (loading) {
    return <div className="card p-6 animate-pulse"><div className="h-20 bg-slate-200 dark:bg-slate-800 rounded-xl" /></div>;
  }

  return (
    <div className="card p-6 hover:shadow-md transition-shadow duration-300 animate-slide-up">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">{title}</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
          {trend && (
            <p className={clsx('text-xs mt-2 font-medium', trend > 0 ? 'text-secondary-500' : 'text-rose-500')}>
              {trend > 0 ? '+' : ''}{trend}% from last month
            </p>
          )}
        </div>
        {Icon && (
          <div className={clsx('w-12 h-12 rounded-xl flex items-center justify-center', colors[color])}>
            <Icon className="w-6 h-6" />
          </div>
        )}
      </div>
    </div>
  );
}

export function Badge({ children, variant = 'default' }) {
  const variants = {
    default: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    success: 'bg-secondary-100 text-secondary-700 dark:bg-secondary-900 dark:text-secondary-300',
    warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
    danger: 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-300',
    info: 'bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300',
  };
  return (
    <span className={clsx('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', variants[variant])}>
      {children}
    </span>
  );
}

export function Modal({ isOpen, onClose, title, children, size = 'md' }) {
  if (!isOpen) return null;
  const sizes = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className={clsx('relative card w-full p-6 animate-slide-up', sizes[size])}>
        {title ? (
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold">{title}</h2>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">&times;</button>
          </div>
        ) : (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-2xl leading-none z-10"
            aria-label="Close"
          >
            &times;
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

export function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 mt-6">
      <button onClick={() => onPageChange(page - 1)} disabled={page <= 1} className="btn-outline px-3 py-1.5 text-sm disabled:opacity-50">Prev</button>
      <span className="text-sm text-slate-500">Page {page} of {totalPages}</span>
      <button onClick={() => onPageChange(page + 1)} disabled={page >= totalPages} className="btn-outline px-3 py-1.5 text-sm disabled:opacity-50">Next</button>
    </div>
  );
}
