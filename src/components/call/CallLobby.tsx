import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import DevicePreview from './DevicePreview';
import type { DeviceChoices } from './CallRoom';
import Spinner from '../Spinner';
import type { CallLobbyInfo } from '../../lib/calls';

/** Cuánto antes de la hora se puede entrar en una llamada programada. */
export const EARLY_ENTRY_MS = 5 * 60_000;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

function countdown(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${rest} min`;
  return `${rest} min`;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

interface CallLobbyProps {
  info: CallLobbyInfo;
  userName: string;
  choices: DeviceChoices;
  onChoices: (value: DeviceChoices) => void;
  joining: boolean;
  /** Aviso de un intento anterior, por ejemplo una conexión perdida. */
  notice?: string | null;
  onJoin: () => void;
}

export default function CallLobby({
  info,
  userName,
  choices,
  onChoices,
  joining,
  notice,
  onJoin,
}: CallLobbyProps) {
  const scheduledMs = info.scheduled_at ? Date.parse(info.scheduled_at) : null;
  const opensAt = scheduledMs === null ? null : scheduledMs - EARLY_ENTRY_MS;
  // Quien organiza puede entrar antes para probar cámara y micrófono.
  const gated = opensAt !== null && !info.anfitrion;
  const now = useNow(gated);
  const early = gated && now < opensAt;
  const ended = info.status === 'terminada' || info.status === 'error';

  const when =
    scheduledMs === null
      ? null
      : `${new Date(scheduledMs).toLocaleDateString('es', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })} a las ${new Date(scheduledMs).toLocaleTimeString('es', {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center gap-3 px-5 py-4 sm:px-8">
        <span className="font-display text-xl font-bold tracking-tight text-dark">Reuniones</span>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-10">
        <div className="flex w-full max-w-5xl flex-col gap-8 lg:flex-row lg:items-center lg:gap-10">
          <div className="min-w-0 lg:flex-[1.2]">
            <DevicePreview value={choices} onChange={onChoices} initials={initialsOf(userName)} />
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:flex-1">
            <div>
              <p className="text-sm text-muted">
                {info.anfitrion ? 'Tú organizas' : 'Vas a entrar en'}
              </p>
              <h1 className="mt-1 wrap-break-word text-3xl font-bold text-dark">{info.titulo}</h1>
            </div>

            {when && (
              <div className="rounded-lg border border-accent bg-surface p-3.5 text-sm leading-relaxed text-dark">
                La reunión es el <b>{when}</b>.
                {early && (
                  <>
                    {' '}
                    Podrás unirte 5 minutos antes (en {countdown(opensAt - now)}).
                  </>
                )}
              </div>
            )}
            {ended && (
              <p role="alert" className="text-sm text-red-700">
                Esta llamada ha terminado.
              </p>
            )}
            {notice && (
              <p role="alert" className="text-sm text-red-700">
                {notice}
              </p>
            )}

            <button
              type="button"
              onClick={onJoin}
              disabled={early || ended || joining}
              className="flex h-13 items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-on-primary transition active:scale-[0.99] disabled:opacity-60"
            >
              {joining && <Spinner />}
              Unirme a la llamada
            </button>
            <Link to="/" className="text-center text-sm font-semibold text-primary underline">
              Volver a reuniones
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
