import { useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import clsx from 'clsx';
import { Bell, BellDot, BellOff, X, Loader2 } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';

function NotificationIcon({ isRead }) {
  if (isRead) {
    return (
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
        <BellOff className="w-5 h-5 text-slate-400" />
      </div>
    );
  }

  return (
    <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-950 flex items-center justify-center flex-shrink-0">
      <BellDot className="w-5 h-5 text-primary-600 dark:text-primary-400" />
    </div>
  );
}

export default function NotificationPanel({
  open,
  onClose,
  notifications,
  loading,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  unreadCount = 0,
}) {
  useEffect(() => {
    if (open) onRefresh();
  }, [open, onRefresh]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-40 transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={clsx(
          'fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-100 dark:border-slate-800 shadow-2xl flex flex-col transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
        aria-hidden={!open}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary-500" />
            <h2 className="text-lg font-semibold">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs font-medium text-primary-500 hover:underline"
              >
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={BellOff}
                title="No notifications"
                description="You're all caught up. New alerts will appear here."
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((notification) => {
                const isRead = !!notification.is_read;
                return (
                  <li key={notification.id}>
                    <button
                      type="button"
                      onClick={() => !isRead && onMarkRead(notification.id)}
                      className={clsx(
                        'w-full text-left px-5 py-4 flex gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors',
                        !isRead && 'bg-primary-50/40 dark:bg-primary-950/20',
                      )}
                    >
                      <NotificationIcon isRead={isRead} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={clsx('text-sm', !isRead ? 'font-semibold text-slate-900 dark:text-white' : 'font-medium text-slate-600 dark:text-slate-300')}>
                            {notification.title}
                          </p>
                          {!isRead && (
                            <span className="w-2 h-2 mt-1.5 rounded-full bg-primary-500 flex-shrink-0" />
                          )}
                        </div>
                        <p className="text-sm text-slate-500 mt-1 break-words">{notification.message}</p>
                        <p className="text-xs text-slate-400 mt-2">
                          {notification.created_at
                            ? formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })
                            : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
