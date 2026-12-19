import React, {useEffect, useState} from 'react';
import {Bell, CheckCheck} from 'lucide-react';
import {apiRequest} from '../lib/api';
import {formatDateTime} from '../lib/format';

export const NotificationsView: React.FC<{
  onNavigate: (tab: string) => void;
  onUnreadChanged: (count: number) => void;
}> = ({onNavigate, onUnreadChanged}) => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>('/api/notifications');
      setItems(res.notifications || []);
      onUnreadChanged((res.notifications || []).filter((n: any) => !n.read).length);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    await apiRequest('/api/notifications/mark-read', {method: 'POST', body: JSON.stringify({})});
    setItems((prev) => prev.map((n) => ({...n, read: true})));
    onUnreadChanged(0);
  };

  const openNotification = async (n: any) => {
    if (!n.read) {
      await apiRequest('/api/notifications/mark-read', {
        method: 'POST',
        body: JSON.stringify({id: n.id}),
      });
      setItems((prev) => {
        const next = prev.map((item) => (item.id === n.id ? {...item, read: true} : item));
        onUnreadChanged(next.filter((i) => !i.read).length);
        return next;
      });
    }
    if (n.linkTab && n.linkTab !== 'notifications') {
      onNavigate(n.linkTab);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F2EC]">Notifications</h1>
          <p className="mt-1 text-sm text-[#9E9B94]">
            Alerts for tasks, videos, posts, referrals, deposits, withdrawals, and announcements.
          </p>
        </div>
        {items.some((n) => !n.read) && (
          <button
            type="button"
            onClick={markAllRead}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#E5C158] hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-[#15151B]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#15151B] p-10 text-center text-sm text-[#9E9B94]">
          <Bell className="mx-auto mb-3 h-6 w-6 text-[#9E9B94]" />
          No notifications yet.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#15151B] overflow-hidden">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => openNotification(n)}
              className={`w-full text-left px-5 py-4 transition-colors cursor-pointer hover:bg-white/[0.03] ${
                n.read ? 'opacity-75' : 'bg-[#D4AF37]/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-xs text-[#9E9B94]">
                <span className={n.read ? '' : 'text-[#E5C158] font-medium'}>
                  {n.type} · {n.read ? 'Read' : 'Unread'}
                </span>
                <span>{formatDateTime(n.createdAt)}</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-[#F5F2EC]">{n.title}</div>
              <p className="mt-0.5 text-sm text-[#A3A09A]">{n.message}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
