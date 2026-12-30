import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { formatDateTime } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../lib/complaintsService';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import type { NotificationItem } from '../types/civic';

interface NotificationsPageProps {
  onNavigate: (path: string) => void;
}

export function NotificationsPage({ onNavigate }: NotificationsPageProps) {
  const { user, authReady, refreshUnreadCount } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listNotifications(user.uid);
      setItems(list);
      await refreshUnreadCount();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, refreshUnreadCount]);

  useEffect(() => {
    if (!authReady || !user) return;
    void loadData();
  }, [authReady, user, loadData]);

  const unreadCount = items.filter((n) => !n.read).length;

  const handleOpen = async (item: NotificationItem) => {
    if (!item.read) {
      try {
        await markNotificationRead(item.id);
        setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
        await refreshUnreadCount();
      } catch {
        // Still allow navigation
      }
    }
    onNavigate(`/complaints/${item.complaintId}`);
  };

  const handleMarkAll = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(items);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      await refreshUnreadCount();
    } catch (err) {
      setError(parseFirestoreErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <WorkspaceShell
      route={{ page: 'notifications' }}
      onNavigate={onNavigate}
      breadcrumb="Citizen Portal / Activity & Alerts"
      title="Notifications"
      actionButton={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={markingAll || unreadCount === 0}
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mark all read</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2 text-slate-600 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh notifications"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <p className="text-sm font-semibold text-slate-900">
            Complaint Updates{' '}
            <span className="font-mono tabular-nums text-xs text-slate-500 ml-1">
              · {unreadCount} unread
            </span>
          </p>
          <p className="text-xs text-slate-500">Click any alert to open the complaint record</p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="w-7 h-7 text-slate-400 mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">No notifications yet</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              You will automatically receive alerts here whenever you submit a complaint or an
              authority posts a status update or official remark.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleOpen(item)}
                  className={`w-full text-left px-6 py-4 transition-colors cursor-pointer ${
                    item.read ? 'bg-white hover:bg-slate-50' : 'bg-blue-50/50 hover:bg-blue-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-slate-900">
                      {!item.read && (
                        <span className="text-blue-700 mr-1.5" aria-label="Unread">
                          Unread ·
                        </span>
                      )}
                      {item.title}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.message}</p>
                  <p className="text-[11px] font-mono tabular-nums text-blue-700 mt-1.5">
                    {item.complaintCode} · View tracking timeline →
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </WorkspaceShell>
  );
}
