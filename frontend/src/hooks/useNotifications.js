import { useState, useEffect, useCallback, useRef } from 'react';
import { miscAPI } from '../services/api';

const DEFAULT_POLL_MS = 5 * 60 * 1000;
const DEFAULT_IDLE_MS = 2 * 60 * 1000;

function isTabVisible() {
  return typeof document !== 'undefined' && document.visibilityState === 'visible';
}

export function useNotifications({
  enabled = true,
  pollMs = DEFAULT_POLL_MS,
  idleMs = DEFAULT_IDLE_MS,
} = {}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userActive, setUserActive] = useState(isTabVisible);
  const lastFetchRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const fetchingRef = useRef(false);

  const refresh = useCallback(async (options = {}) => {
    const force = options === true || options.force === true;
    if (!enabled) return;
    if (!force && !isTabVisible()) return;

    const now = Date.now();
    if (!force && lastFetchRef.current && now - lastFetchRef.current < pollMs) return;
    if (fetchingRef.current) return;

    fetchingRef.current = true;
    try {
      const { data } = await miscAPI.notifications({ limit: 50 });
      setNotifications(data.notifications || []);
      lastFetchRef.current = Date.now();
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [enabled, pollMs]);

  useEffect(() => {
    if (!enabled) return undefined;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
      if (isTabVisible()) setUserActive(true);
    };

    const syncActiveState = () => {
      const visible = isTabVisible();
      const recentlyActive = Date.now() - lastActivityRef.current < idleMs;
      setUserActive(visible && recentlyActive);
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'focus'];
    activityEvents.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    document.addEventListener('visibilitychange', syncActiveState);

    markActivity();
    syncActiveState();

    const idleTimer = setInterval(syncActiveState, 30000);

    return () => {
      activityEvents.forEach((event) => window.removeEventListener(event, markActivity));
      document.removeEventListener('visibilitychange', syncActiveState);
      clearInterval(idleTimer);
    };
  }, [enabled, idleMs]);

  useEffect(() => {
    if (!enabled) {
      setNotifications([]);
      setLoading(false);
      return undefined;
    }

    if (!userActive) return undefined;

    const isStale = () => !lastFetchRef.current || Date.now() - lastFetchRef.current >= pollMs;

    if (isStale()) {
      refresh({ force: true });
    }

    const interval = setInterval(() => {
      if (!isTabVisible()) return;
      if (Date.now() - lastActivityRef.current >= idleMs) return;
      refresh({ force: true });
    }, pollMs);

    return () => clearInterval(interval);
  }, [enabled, pollMs, userActive, refresh, idleMs]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = useCallback(async (id) => {
    try {
      await miscAPI.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch {
      // ignore
    }
  }, []);

  const markAllRead = useCallback(async () => {
    let unreadIds = [];
    setNotifications((prev) => {
      unreadIds = prev.filter((n) => !n.is_read).map((n) => n.id);
      return prev.map((n) => ({ ...n, is_read: true }));
    });

    try {
      await miscAPI.markAllNotificationsRead();
    } catch (err) {
      if (err.response?.status === 404 && unreadIds.length > 0) {
        await Promise.all(unreadIds.map((id) => miscAPI.markNotificationRead(id).catch(() => {})));
      } else {
        refresh({ force: true });
      }
    }
  }, [refresh]);

  return { notifications, loading, unreadCount, refresh, markRead, markAllRead };
}
