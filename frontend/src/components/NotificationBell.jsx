import { useCallback, useEffect, useRef, useState } from 'react';
import notificationService from '../services/notificationService';
import { formatDateTime } from '../utils/formatters';

export const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await notificationService.getAll({ limit: 15 });
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unreadCount || 0);
    } catch {
      // Ignore polling failures silently
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 30000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    setLoading(true);
    try {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        aria-label="Notifications"
        className="relative w-10 h-10 rounded-full border border-outline-variant bg-surface flex items-center justify-center text-on-surface hover:bg-surface-container"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          notifications
        </span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-accent text-on-accent text-label-sm font-label flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface border border-outline-variant rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="px-gutter-md py-3 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
            <span className="font-headline text-title-sm text-on-surface">
              Notifications ({unreadCount} unread)
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={handleMarkAllRead}
                className="font-label text-label-sm text-primary hover:underline disabled:opacity-60"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant">
            {notifications.length === 0 ? (
              <div className="p-gutter-lg text-center text-body-sm text-on-surface-variant">
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => !n.isRead && handleMarkRead(n._id)}
                  className={`w-full text-left p-gutter-md flex items-start gap-gutter-sm hover:bg-surface-container-low transition-colors ${
                    n.isRead ? 'opacity-75' : 'bg-primary-container/25'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
                      n.isRead ? 'bg-outline' : 'bg-primary'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-label-md text-on-surface">{n.title}</p>
                    <p className="text-body-sm text-on-surface-variant mt-0.5">{n.message}</p>
                    <span className="text-label-sm text-secondary-text block mt-1">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
