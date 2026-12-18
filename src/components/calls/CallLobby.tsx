import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BackIcon, CalendarIcon, MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from '../ui/Icons';
import DevicePreview from './DevicePreview';
import type { DeviceChoices } from './CallRoom';
import type { IconComponent } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import type { CallLobbyInfo } from '../../lib/calls/calls';

export const EARLY_ENTRY_MS = 5 * 60_000;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

function parts(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return [
    { label: 'días', value: Math.floor(total / 86400) },
    { label: 'horas', value: Math.floor(total / 3600) % 24 },
    { label: 'min', value: Math.floor(total / 60) % 60 },
    { label: 'seg', value: total % 60 },
  ];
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
  notice?: string | null;
  onJoin: () => void;
  onOpenNow: () => void;
  opening: boolean;
}

function Badge({ tone, children }: { tone: 'live' | 'soon' | 'off'; children: string }) {
  const style = {
    live: 'bg-live-bg text-live',
    soon: 'bg-light text-primary',
    off: 'bg-accent text-muted',
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-sm font-semibold ${style}`}>
      {tone === 'live' && <span className="size-2 rounded-full bg-live" />}
      {children}
    </span>
  );
}

function Status({ on, Icon, OffIcon, label }: { on: boolean; Icon: IconComponent; OffIcon: IconComponent; label: string }) {
  const Shown = on ? Icon : OffIcon;
  return (
    <li className={`flex items-center gap-2 text-sm ${on ? 'text-dark' : 'text-muted'}`}>
      <span className={`flex size-8 items-center justify-center rounded-full ${on ? 'bg-light text-primary' : 'bg-accent text-muted'}`}>
        <Shown size={16} />
      </span>
      {label} {on ? `activad${label === 'Cámara' ? 'a' : 'o'}` : `apagad${label === 'Cámara' ? 'a' : 'o'}`}
    </li>
  );
}

export default function CallLobby({
  info,
  userName,
  choices,
  onChoices,
  joining,
  notice,
  onJoin,
  onOpenNow,
  opening,
}: CallLobbyProps) {
  const scheduledMs = info.scheduled_at ? Date.parse(info.scheduled_at) : null;
  const opensAt = scheduledMs === null ? null : scheduledMs - EARLY_ENTRY_MS;
  const gated = opensAt !== null && !info.anfitrion;
  const now = useNow(opensAt !== null);
  const early = gated && now < opensAt;
  const closedToOthers = opensAt !== null && now < opensAt;
  const ended = info.status === 'terminada' || info.status === 'error';

  const date =
    scheduledMs === null
      ? null
      : new Date(scheduledMs).toLocaleDateString('es', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        });
  const time =
    scheduledMs === null
      ? null
      : new Date(scheduledMs).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8 sm:py-4">
        <span className="font-display text-xl font-bold tracking-tight text-dark">Reuniones</span>
        {userName && (
          <span className="flex items-center gap-2.5 rounded-full border border-accent bg-surface py-1 pl-1 pr-4 text-sm font-medium text-dark">
            <span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">
              {initialsOf(userName)}
            </span>
            <span className="max-w-40 truncate">{userName}</span>
          </span>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 pb-6 sm:px-8 sm:pb-12 sm:pt-2">
        <div className="grid w-full gap-4 sm:gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
          <DevicePreview
            value={choices}
            onChange={onChoices}
            initials={initialsOf(userName)}
            name={userName || undefined}
          />

          <section className="flex flex-col gap-4 rounded-3xl border border-accent bg-surface p-4 shadow-sm sm:gap-6 sm:p-8">
            <div className="flex flex-col gap-2 sm:gap-3">
              {ended ? (
                <Badge tone="off">Terminada</Badge>
              ) : info.status === 'en_vivo' ? (
                <Badge tone="live">En vivo ahora</Badge>
              ) : (
                <Badge tone="soon">Programada</Badge>
              )}
              <h1 className="wrap-break-word text-2xl font-bold leading-tight tracking-tight text-dark sm:text-4xl">
                {info.titulo}
              </h1>
              <p className="text-sm text-muted">
                {info.anfitrion ? 'Tú organizas esta llamada' : 'Estás a punto de unirte'}
              </p>
            </div>

            {date && (
              <div className="flex items-center gap-3 rounded-2xl bg-light p-3 sm:p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-primary">
                  <CalendarIcon size={22} />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-dark first-letter:uppercase">{date}</p>
                  <p className="text-sm text-muted">a las {time}</p>
                </div>
              </div>
            )}

            {early && (
              <div>
                <p className="mb-2 text-sm text-muted">Podrás unirte 5 minutos antes. Faltan</p>
                <div className="grid grid-cols-4 gap-2" role="timer">
                  {parts(opensAt - now).map((part) => (
                    <div key={part.label} className="rounded-xl border border-accent py-2.5 text-center">
                      <p className="text-2xl font-bold tabular-nums text-dark">
                        {String(part.value).padStart(2, '0')}
                      </p>
                      <p className="text-xs text-muted">{part.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* En móvil sobra: los botones sobre la vista previa ya lo muestran. */}
            <ul className="hidden flex-wrap gap-x-6 gap-y-2 sm:flex">
              <Status on={choices.mic} Icon={MicIcon} OffIcon={MicOffIcon} label="Micrófono" />
              <Status on={choices.camera} Icon={VideoIcon} OffIcon={VideoOffIcon} label="Cámara" />
            </ul>

            {info.grabar && !ended && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <b>Esta llamada se grabará.</b> El audio se graba al entrar y se transcribe después.
              </p>
            )}

            {(ended || notice) && (
              <p role="alert" className="rounded-xl bg-live-bg px-4 py-3 text-sm text-live">
                {ended ? 'Esta llamada ha terminado.' : notice}
              </p>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onJoin}
                disabled={early || ended || joining}
                className="flex h-14 items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-on-primary shadow-sm transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {joining && <Spinner />}
                {early ? `Disponible a las ${new Date(opensAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}` : 'Unirme a la llamada'}
              </button>
              {info.anfitrion && closedToOthers && !ended && (
                <div className="rounded-xl border border-accent p-3.5">
                  <p className="text-sm text-muted">
                    Los invitados solo pueden entrar 5 minutos antes. Si abres la llamada ahora,
                    podrán unirse desde ya.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenNow}
                    disabled={opening || joining}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg border-[1.5px] border-primary text-sm font-semibold text-primary transition hover:bg-light active:scale-[0.99] disabled:opacity-60"
                  >
                    {opening && <Spinner />}
                    Abrir la llamada ahora para todos
                  </button>
                </div>
              )}
              <Link
                to="/"
                className="flex h-11 items-center justify-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <BackIcon size={16} />
                Volver a reuniones
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
