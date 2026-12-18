import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import CallStatusText from '../calls/CallStatusText';
import { BellIcon } from '../ui/Icons';
import InvitationRows from '../workspaces/InvitationRows';
import { useInvitations } from '../../lib/workspaces/invitations';
import { joinPath, useOpenCalls } from '../../lib/calls/openCalls';
import { useDismiss } from '../../lib/shared/useDismiss';

export default function NotificationBell({
  className,
  notify,
}: {
  className: string;
  notify: (text: string) => void;
}) {
  const {
    notifications: calls,
    notificationsTotal,
    loadMoreNotifications,
  } = useOpenCalls();
  const { invitations } = useInvitations();
  const total = notificationsTotal + invitations.length;
  const { key } = useLocation();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === key;
  const box = useRef<HTMLDivElement>(null);

  useDismiss(box, open, () => setOpenAt(null), 'bubble');

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={
          total > 0 ? `Notificaciones, ${total} sin atender` : 'Notificaciones'
        }
        aria-expanded={open}
        onClick={() => setOpenAt(open ? null : key)}
        className={`relative flex size-11 items-center justify-center rounded-full ${className}`}
      >
        <BellIcon size={22} />
        {total > 0 && (
          <span
            key={total}
            className="motion-safe:animate-bump absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
            {total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-accent bg-surface text-dark shadow-xl origin-top-right motion-safe:animate-pop-in">
          <p className="border-b border-accent px-4 py-3 font-semibold">Notificaciones</p>
          {invitations.length > 0 && (
            <InvitationRows invitations={invitations} notify={notify} compact />
          )}
          {total === 0 ? (
            <p className="px-4 py-5 text-sm text-muted">No tienes notificaciones.</p>
          ) : calls.length > 0 && (
            <ul className="max-h-[60dvh] overflow-y-auto">
              {calls.map((call) => (
                <li
                  key={call.code}
                  className="flex items-center gap-3 border-b border-accent px-4 py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{call.title}</p>
                    <p className="text-xs text-muted">
                      <CallStatusText call={call} />
                    </p>
                  </div>
                  <Link
                    to={joinPath(call)}
                    className="flex h-9 shrink-0 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary"
                  >
                    Unirse
                  </Link>
                </li>
              ))}
              {calls.length < notificationsTotal && (
                <li>
                  <button
                    type="button"
                    onClick={loadMoreNotifications}
                    className="w-full px-4 py-3 text-sm font-semibold text-primary"
                  >
                    Cargar más
                  </button>
                </li>
              )}
            </ul>
          )}
          <Link
            to="/notificaciones"
            className="block border-t border-accent px-4 py-3 text-center text-sm font-semibold text-primary"
          >
            Ver todas
          </Link>
        </div>
      )}
    </div>
  );
}
