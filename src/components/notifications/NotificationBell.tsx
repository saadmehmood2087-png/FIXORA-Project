import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { formatNotificationDateTime } from '../../services/notificationService';
import { AppNotification, NotificationType } from '../../types';

interface NotificationBellProps {
  notifications: AppNotification[];
  unreadCount: number;
  loading?: boolean;
  onSelectNotification: (notification: AppNotification) => void;
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  buttonSize?: 'desktop' | 'mobile';
}

function getNotificationIcon(type: NotificationType): React.ReactNode {
  switch (type) {
    case 'booking_submitted':
      return <ClipboardList className="w-4 h-4 text-[#0D9488]" />;
    case 'booking_confirmed':
    case 'booking_completed':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    case 'technician_assigned':
      return <UserCheck className="w-4 h-4 text-[#0D9488]" />;
    case 'job_assigned':
      return <Briefcase className="w-4 h-4 text-[#0A1628]" />;
    case 'booking_cancelled':
      return <XCircle className="w-4 h-4 text-red-600" />;
    default:
      return <Clock className="w-4 h-4 text-amber-600" />;
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  notifications,
  unreadCount,
  loading = false,
  onSelectNotification,
  onMarkAsRead,
  onMarkAllAsRead,
  buttonSize = 'desktop',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        title="Notifications"
        className={`relative rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          buttonSize === 'mobile' ? 'w-11 h-11' : 'w-9 h-9'
        } ${
          open
            ? 'bg-teal-50 text-[#0D9488]'
            : 'text-slate-600 hover:text-[#0A1628] hover:bg-slate-100'
        }`}
      >
        <Bell className={buttonSize === 'mobile' ? 'w-5 h-5' : 'w-4 h-4'} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0D9488] text-white font-mono text-[10px] font-bold leading-none flex items-center justify-center ring-2 ring-white tabular-nums"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-50"
        >
          {/* Panel Header */}
          <div className="px-4 py-3.5 bg-[#0A1628] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-300" />
              <h3 className="text-sm font-bold">Notifications</h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#0D9488] text-white font-mono text-[11px] font-semibold tabular-nums">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:text-white transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-5 py-9 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#0A1628]">No notifications yet</p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Booking confirmations, technician assignments, and status updates will
                  appear here in real time.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-3.5 transition-colors ${
                    item.isRead
                      ? 'bg-white hover:bg-slate-50/80'
                      : 'bg-teal-50/45 hover:bg-teal-50/75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                        item.isRead
                          ? 'bg-slate-50 border-slate-200/80'
                          : 'bg-white border-teal-200'
                      }`}
                    >
                      {getNotificationIcon(item.type)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onSelectNotification(item);
                        }}
                        className="w-full text-left cursor-pointer group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs leading-snug group-hover:text-[#0D9488] transition-colors ${
                              item.isRead
                                ? 'font-semibold text-slate-700'
                                : 'font-bold text-[#0A1628]'
                            }`}
                          >
                            {item.title}
                          </p>
                          {!item.isRead && (
                            <span
                              aria-label="Unread"
                              className="w-2 h-2 rounded-full bg-[#0D9488] shrink-0 mt-1"
                            />
                          )}
                        </div>

                        <p className="mt-1 text-xs text-slate-600 leading-relaxed break-words">
                          {item.message}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="tabular-nums">
                            {formatNotificationDateTime(item.createdAt)}
                          </span>
                          <span className="font-semibold text-[#0D9488]">
                            {item.isRead ? 'Read' : 'Unread'}
                            {item.bookingId ? ` · ${item.bookingId}` : ''}
                          </span>
                        </div>
                      </button>

                      {!item.isRead && (
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMarkAsRead(item.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:border-[#0D9488] hover:text-[#0D9488] text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Mark as read</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
