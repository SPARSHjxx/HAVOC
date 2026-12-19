import React from 'react';
import { Bell, X, CheckCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { requestBrowserNotificationPermission } from '../../services/integrations';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  scope: 'owner' | 'staff' | 'player';
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose, scope }) => {
  const { db, user, markAllNotificationsRead, pushToast } = useApp();

  if (!open) return null;

  const items = db.notifications.filter((n) => {
    if (scope === 'player') {
      const targetMatch = n.target === 'player' || n.target === 'all';
      return targetMatch && (!n.userId || n.userId === user?.id);
    }
    return n.target === scope || n.target === 'all' || (scope === 'owner' && n.target === 'staff');
  });

  const handleEnableBrowser = async () => {
    const ok = await requestBrowserNotificationPermission();
    pushToast(
      ok ? 'Browser notifications enabled' : 'Notifications blocked or unavailable in preview',
      ok ? 'success' : 'warning'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md bg-[#121212] border-l border-[#262626] h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#FF8A00]" />
            <h2 className="font-semibold text-base text-[#FFFFFF]">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => markAllNotificationsRead(scope)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark read
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-[#262626] bg-[#0A0A0A]/60 flex items-center justify-between gap-3">
          <p className="text-xs text-[#9CA3AF]">Receive time-over, offer & booking alerts in your browser.</p>
          <button
            type="button"
            onClick={handleEnableBrowser}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:border-[#FF8A00] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Enable
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#262626]">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#9CA3AF]">No notifications right now.</div>
          ) : (
            items.map((n) => (
              <div key={n.id} className={`px-5 py-4 ${n.read ? 'opacity-70' : 'bg-[#1A1A1A]/40'}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-[#FFFFFF]">{n.title}</p>
                  <span className="text-[11px] font-mono tabular-nums text-[#6B7280] shrink-0">
                    {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{n.body}</p>
                <p className="text-[11px] text-[#6B7280] mt-2 capitalize">
                  {n.kind} · {n.read ? 'Read' : 'Unread'}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
