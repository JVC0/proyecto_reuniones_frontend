import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import Elapsed from './Elapsed';
import { BellIcon } from './Icons';
import { callSummary, isNotification, joinPath, useOpenCalls } from '../lib/openCalls';

const SHOWN = 4;

/** Campana con las últimas notificaciones; el resto, en su página. */
export default function NotificationBell({ className }: { className: string }) {
  const calls = useOpenCalls().calls.filter(isNotification);
  const { key } = useLocation();
  // Abierto solo en la pantalla donde se abrió: al navegar se cierra solo.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === key;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpenAt(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenAt(null);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={
          calls.length > 0 ? `Notificaciones, ${calls.length} sin atender` : 'Notificaciones'
        }
        aria-expanded={open}
        onClick={() => setOpenAt(open ? null : key)}
        className={`relative flex size-11 items-center justify-center rounded-full ${className}`}
      >
        <BellIcon size={22} />
        {calls.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
            {calls.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-accent bg-surface text-dark shadow-xl">
          <p className="border-b border-accent px-4 py-3 font-semibold">Notificaciones</p>
          {calls.length === 0 ? (
            <p className="px-4 py-5 text-sm text-primary">No tienes notificaciones.</p>
          ) : (
            <ul className="max-h-[60dvh] overflow-y-auto">
              {calls.slice(0, SHOWN).map((call) => (
                <li
                  key={call.code}
                  className="flex items-center gap-3 border-b border-accent px-4 py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{call.title}</p>
                    <p className="text-xs text-primary">
                      {callSummary(call)}
                      {call.status === 'en_vivo' && call.started_at && (
                        <>
                          {' · '}
                          <Elapsed since={Date.parse(call.started_at)} />
                        </>
                      )}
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
