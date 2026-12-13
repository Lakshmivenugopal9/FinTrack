import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCircle2, Info, ShieldAlert, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { NotificationItem } from '../../types/finance.ts';

export const NotificationsView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/notifications');
      if (resp.ok) setItems((await resp.json()).notifications || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, refreshKey]);

  const markRead = async (id: number) => {
    await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadNotifications();
    onChanged();
  };

  const markAllRead = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
    onChanged();
  };

  const removeNotification = async (id: number) => {
    await authFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    await loadNotifications();
    onChanged();
  };

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Notifications &amp; Reminders
          </h2>
          <p className="text-sm text-slate-500">
            Alerts triggered automatically by your balances, budget thresholds, scheduled bills, and
            savings milestones.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>Mark all as read</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Checking alerts...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-[#0F172A]">No notifications right now</p>
            <p className="text-xs text-slate-500">
              Alerts appear here when accounts cross thresholds, budgets approach limits, or bills
              come due.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => {
              const Icon =
                n.severity === 'danger'
                  ? ShieldAlert
                  : n.severity === 'warning'
                    ? AlertTriangle
                    : n.severity === 'success'
                      ? CheckCircle2
                      : Info;
              const iconColor =
                n.severity === 'danger'
                  ? 'text-red-600'
                  : n.severity === 'warning'
                    ? 'text-amber-600'
                    : n.severity === 'success'
                      ? 'text-[#16A34A]'
                      : 'text-[#0F172A]';
              return (
                <div
                  key={n.id}
                  className={`px-6 py-4 flex items-start justify-between gap-4 ${
                    n.isRead ? 'bg-white' : 'bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {n.title}
                        {!n.isRead && (
                          <span className="ml-2 text-[11px] font-medium text-[#15803D]">
                            · New
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-600">{n.message}</p>
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="px-2.5 py-1 text-xs font-medium text-[#0F172A] border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                      >
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeNotification(n.id)}
                      aria-label="Delete notification"
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
