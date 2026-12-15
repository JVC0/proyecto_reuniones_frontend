// Los objetos de LiveKit cambian por dentro sin cambiar de referencia: con el
// compilador de React la pantalla se quedaría con valores viejos.
'use no memo';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type SubmitEvent } from 'react';
import {
  isTrackReference,
  LiveKitRoom,
  RoomAudioRenderer,
  StartAudio,
  useChat,
  useConnectionState,
  useIsMuted,
  useIsSpeaking,
  useLocalParticipant,
  useParticipantInfo,
  useParticipants,
  useRoomInfo,
  useTracks,
  VideoTrack,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import { ConnectionState, DisconnectReason, Track, type Participant } from 'livekit-client';
import {
  ChatIcon,
  LinkIcon,
  MicIcon,
  MicOffIcon,
  PauseIcon,
  PlayIcon,
  ScreenShareIcon,
  SendIcon,
  UsersIcon,
  VideoIcon,
  VideoOffIcon,
} from '../Icons';
import Elapsed from '../Elapsed';
import Spinner from '../Spinner';
import type { HostState } from '../../lib/calls';

export interface DeviceChoices {
  mic: boolean;
  camera: boolean;
  micId?: string;
  cameraId?: string;
}

export interface HostControls {
  state: HostState | null;
  admit: (requestId: string) => Promise<unknown>;
  /** Sin esto no se ofrece grabar. */
  setRecording?: (record: boolean) => Promise<unknown>;
  end: () => Promise<unknown>;
}

interface CallRoomProps {
  url: string;
  token: string;
  title: string;
  choices: DeviceChoices;
  /** Solo para el anfitrión. */
  host: HostControls | null;
  inviteUrl: string;
  /** Inicio de la llamada en milisegundos, si se sabe fuera de la sala. */
  startedAt?: number;
  /** Se sale de la sala, por decisión propia o porque la llamada terminó. */
  onLeave: (reason: 'left' | 'ended' | 'lost') => void;
  notify: (text: string) => void;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Algo ha fallado.');

/**
 * LiveKit solo dice "websocket error". Se prueba el mismo servidor por https para
 * distinguir un certificado rechazado, una red que lo bloquea o un fallo de LiveKit.
 */
async function explainConnectionFailure(url: string): Promise<string> {
  const probe = url.replace(/^ws/, 'http');
  const host = new URL(probe).host;
  try {
    await fetch(probe, { mode: 'no-cors', cache: 'no-store' });
  } catch {
    return `Este navegador no puede conectar con ${host}. Revisa que la hora del equipo sea la correcta, que no haya una VPN, un antivirus o un filtro de red que lo bloquee, o prueba con otra red.`;
  }
  return `${host} responde, pero la sala no abre. Prueba a recargar la página o a volver a entrar.`;
}

export default function CallRoom(props: CallRoomProps) {
  const { url, token, choices, onLeave, notify } = props;
  const diagnosing = useRef(false);
  return (
    <LiveKitRoom
      serverUrl={url}
      token={token}
      connect
      audio={choices.mic && { deviceId: choices.micId }}
      video={choices.camera && { deviceId: choices.cameraId }}
      // Con la ventana minimizada el vídeo sigue llegando.
      options={{ adaptiveStream: { pauseVideoInBackground: false }, dynacast: true }}
      onDisconnected={(reason) => {
        // Las salidas propias se avisan desde los botones.
        if (reason === DisconnectReason.CLIENT_INITIATED) return;
        const ended =
          reason === DisconnectReason.ROOM_DELETED ||
          reason === DisconnectReason.PARTICIPANT_REMOVED;
        onLeave(ended ? 'ended' : 'lost');
      }}
      onMediaDeviceFailure={() => notify('No se pudo usar la cámara o el micrófono.')}
      onError={(err) => {
        if (!/signal connection|websocket/i.test(err.message)) {
          notify(`Problema con la llamada: ${err.message}`);
          return;
        }
        // LiveKit reintenta y avisa en cada intento: se explica una sola vez.
        if (diagnosing.current) return;
        diagnosing.current = true;
        void explainConnectionFailure(url)
          .then(notify)
          .catch(() => notify('No se pudo conectar con el servidor de llamadas.'));
      }}
      className="call-room flex h-dvh flex-col bg-(--call-bg) text-(--call-text)"
    >
      <Room {...props} />
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}

interface RoomMetadata {
  titulo?: string;
  /** Inicio de la llamada, ISO 8601. */
  iniciada_en?: string;
  transcribir?: boolean;
  /** Segundos grabados antes del tramo actual. */
  grabado_segundos?: number;
  /** Inicio del tramo actual, ISO 8601; null si no se está grabando. */
  grabando_desde?: string | null;
}

interface ParticipantMetadata {
  externo?: boolean;
  anfitrion?: boolean;
  empresa?: string;
}

function parseMetadata<T extends object>(raw: string | undefined): Partial<T> {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    return value && typeof value === 'object' ? (value as Partial<T>) : {};
  } catch {
    return {};
  }
}

function Room({ title, host, inviteUrl, startedAt, onLeave, notify }: CallRoomProps) {
  const [panel, setPanel] = useState<'people' | 'chat'>('people');
  const meta = parseMetadata<RoomMetadata>(useRoomInfo().metadata);
  // Lo dice el servidor: así la sala, el botón y la lista no se contradicen.
  const recording = !!meta.grabando_desde;
  const connection = useConnectionState();
  // Aquí y no en el panel, para no perder los mensajes al cerrarlo.
  const chat = useChat();
  const participants = useParticipants();
  const tracks = useTracks(
    [
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Camera, withPlaceholder: true },
    ],
    { onlySubscribed: false },
  );

  // Sin dato del servidor, desde que entró quien lleva más tiempo en la sala.
  const joined = participants.flatMap((p) => (p.joinedAt ? [p.joinedAt.getTime()] : []));
  const since =
    (meta.iniciada_en ? Date.parse(meta.iniciada_en) : startedAt) ??
    (joined.length > 0 ? Math.min(...joined) : undefined);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      notify('Enlace de invitación copiado.');
    } catch {
      notify(`No se pudo copiar. El enlace es ${inviteUrl}`);
    }
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--call-line) px-4 py-3 sm:px-6">
        <h1 className="min-w-0 flex-1 basis-60 truncate text-lg font-semibold">
          {meta.titulo || title}
        </h1>
        {since !== undefined && (
          <span className="text-sm text-(--call-muted)">
            <span className="sr-only">Duración: </span>
            <Elapsed since={since} />
          </span>
        )}
        {connection !== ConnectionState.Connected && (
          <span role="status" className="flex items-center gap-2 text-sm text-(--call-muted)">
            <Spinner className="size-4" />
            {connection === ConnectionState.Connecting ? 'Conectando…' : 'Reconectando…'}
          </span>
        )}
        {recording && <RecordingBadge meta={meta} />}
        {meta.transcribir && (
          <span className="text-sm text-(--call-muted)">Se transcribirá al terminar</span>
        )}
        <button
          type="button"
          onClick={copyInvite}
          className="flex h-10 items-center gap-2 rounded-lg border border-(--call-line) px-3 text-sm font-semibold"
        >
          <LinkIcon size={16} />
          Copiar enlace de invitación
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <section
          aria-label="Participantes en vídeo"
          className="grid flex-1 auto-rows-min grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] content-start gap-3 p-4 md:overflow-y-auto"
        >
          {tracks.map((trackRef) => (
            <Tile key={`${trackRef.participant.identity}-${trackRef.source}`} trackRef={trackRef} />
          ))}
        </section>

        <aside className="flex shrink-0 flex-col gap-4 border-t border-(--call-line) bg-(--call-panel) p-4 md:w-80 md:overflow-y-auto md:border-l md:border-t-0">
          {host && <WaitingRoom host={host} notify={notify} />}
          {panel === 'people' ? (
            <People participants={participants} />
          ) : (
            <Chat chat={chat} notify={notify} />
          )}
          {host && meta.transcribir && (
            <p className="mt-auto rounded-lg bg-(--call-tile) p-3 text-xs leading-relaxed text-(--call-muted)">
              Al terminar, la grabación pasa sola a tu lista como <b>Transcribiendo…</b> y luego{' '}
              <b>Transcrita</b>, con el nombre de cada persona.
            </p>
          )}
        </aside>
      </div>

      <Controls
        host={host}
        recording={recording}
        panel={panel}
        setPanel={setPanel}
        onLeave={onLeave}
        notify={notify}
      />
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

function RecordingBadge({ meta }: { meta: Partial<RoomMetadata> }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Sin la hora de inicio que pone el servidor no se inventa un contador.
  const since = meta.grabando_desde ? Date.parse(meta.grabando_desde) : NaN;
  const seconds = Number.isNaN(since)
    ? null
    : (meta.grabado_segundos ?? 0) + Math.max(0, Math.floor((now - since) / 1000));

  return (
    <span className="flex items-center gap-2 rounded-full bg-red-950 px-3 py-1.5 text-sm font-semibold tabular-nums text-red-100">
      <span className="size-2.5 rounded-full bg-red-500" />
      REC{seconds !== null && ` ${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`}
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || '?';

const colorIndex = (identity: string) =>
  Array.from(identity).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 8;

function Tile({ trackRef }: { trackRef: TrackReferenceOrPlaceholder }) {
  const { participant, source } = trackRef;
  const info = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const micOff = useIsMuted({ participant, source: Track.Source.Microphone });
  const videoOff = useIsMuted(trackRef);
  const name = info.name || info.identity || 'Invitado';
  const screen = source === Track.Source.ScreenShare;
  const external = parseMetadata<ParticipantMetadata>(info.metadata).externo;

  return (
    <div
      className={`relative flex aspect-16/10 items-center justify-center overflow-hidden rounded-xl border-3 bg-(--call-tile) ${
        speaking && !screen ? 'border-(--call-speaking)' : 'border-transparent'
      } ${screen ? 'col-span-full' : ''}`}
    >
      {isTrackReference(trackRef) && (screen || !videoOff) ? (
        <VideoTrack
          trackRef={trackRef}
          className={`size-full ${screen ? 'object-contain' : 'object-cover'} ${
            participant.isLocal && !screen ? '-scale-x-100' : ''
          }`}
        />
      ) : (
        <span
          aria-hidden
          className="flex size-18 items-center justify-center rounded-full bg-(--spk) text-2xl font-semibold text-(--t-on-spk)"
          style={{ '--spk': `var(--spk-${colorIndex(info.identity ?? '')})` } as CSSProperties}
        >
          {initials(name)}
        </span>
      )}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center gap-1.5">
        <span className="min-w-0 truncate rounded-md bg-black/60 px-2 py-1 text-sm text-white">
          {screen ? `Pantalla de ${name}` : name}
        </span>
        {external && (
          <span className="shrink-0 rounded-md bg-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-950">
            Externo
          </span>
        )}
      </div>
      {micOff && !screen && (
        <span className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-black/60 text-red-300">
          <MicOffIcon size={16} />
          <span className="sr-only">Micrófono silenciado</span>
        </span>
      )}
    </div>
  );
}

function WaitingRoom({ host, notify }: { host: HostControls; notify: (text: string) => void }) {
  const [admitting, setAdmitting] = useState<string | null>(null);
  const waiting = host.state?.en_espera ?? [];
  if (waiting.length === 0) return null;

  async function admit(id: string) {
    setAdmitting(id);
    try {
      await host.admit(id);
    } catch (err) {
      notify(errorText(err));
    } finally {
      setAdmitting(null);
    }
  }

  return (
    <div role="status" className="shrink-0 rounded-lg border border-(--call-speaking)/50 bg-(--call-tile) p-3">
      <p className="mb-2 text-xs font-semibold">En sala de espera</p>
      <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
        {waiting.map((guest) => (
          <li key={guest.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">
              {guest.nombre}
              {guest.externo && <span className="text-xs text-amber-200"> · Externo</span>}
            </span>
            <button
              type="button"
              onClick={() => admit(guest.id)}
              disabled={admitting === guest.id}
              className="h-9 shrink-0 rounded-lg bg-(--call-speaking) px-3 text-sm font-semibold text-black disabled:opacity-60"
            >
              Admitir
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function People({ participants }: { participants: Participant[] }) {
  const isExternal = (p: Participant) => !!parseMetadata<ParticipantMetadata>(p.metadata).externo;
  const groups = [
    ['Tu equipo', participants.filter((p) => !isExternal(p))],
    ['Externos', participants.filter(isExternal)],
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Participantes ({participants.length})</h2>
      {groups.map(
        ([label, list]) =>
          list.length > 0 && (
            <div key={label}>
              <h3 className="mb-2 text-xs font-semibold text-(--call-muted)">{label}</h3>
              <ul className="flex flex-col gap-2 text-sm">
                {list.map((p) => (
                  <Person key={p.identity} participant={p} />
                ))}
              </ul>
            </div>
          ),
      )}
    </div>
  );
}

function Person({ participant }: { participant: Participant }) {
  const info = useParticipantInfo({ participant });
  const { anfitrion, empresa } = parseMetadata<ParticipantMetadata>(info.metadata);
  return (
    <li className="truncate">
      {info.name || info.identity}
      {empresa && ` · ${empresa}`}
      {anfitrion && <span className="text-(--call-muted)"> (organizador)</span>}
    </li>
  );
}

interface ChatProps {
  chat: ReturnType<typeof useChat>;
  notify: (text: string) => void;
}

function Chat({ chat, notify }: ChatProps) {
  const [draft, setDraft] = useState('');

  async function send(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      await chat.send(text);
    } catch (err) {
      setDraft(text);
      notify(errorText(err));
    }
  }

  return (
    <div className="flex min-h-60 flex-1 flex-col gap-3 md:min-h-0">
      <h2 className="text-base font-semibold">Chat</h2>
      <ol aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-y-auto text-sm">
        {chat.chatMessages.length === 0 && (
          <li className="text-(--call-muted)">Los mensajes solo se ven durante la llamada.</li>
        )}
        {chat.chatMessages.map((m) => (
          <li key={m.id} className="wrap-break-word">
            <b className="block text-xs text-(--call-muted)">{m.from?.name || m.from?.identity}</b>
            {m.message}
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="flex gap-2">
        <input
          aria-label="Mensaje"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Escribe un mensaje…"
          className="h-10 min-w-0 flex-1 rounded-lg border border-(--call-line) bg-(--call-bg) px-3 text-base outline-hidden focus:border-(--call-speaking)"
        />
        <button
          type="submit"
          aria-label="Enviar"
          disabled={chat.isSending}
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-(--call-tile)"
        >
          <SendIcon size={18} />
        </button>
      </form>
    </div>
  );
}

interface ControlsProps {
  host: HostControls | null;
  recording: boolean;
  panel: 'people' | 'chat';
  setPanel: (panel: 'people' | 'chat') => void;
  onLeave: CallRoomProps['onLeave'];
  notify: (text: string) => void;
}

function Controls({ host, recording, panel, setPanel, onLeave, notify }: ControlsProps) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const [busy, setBusy] = useState<'recording' | 'end' | null>(null);

  const device = (change: Promise<unknown>) =>
    void change.catch(() => notify('No se pudo cambiar. Revisa los permisos del navegador.'));

  async function run(action: 'recording' | 'end', task: () => Promise<unknown>) {
    setBusy(action);
    try {
      await task();
      if (action === 'end') onLeave('ended');
    } catch (err) {
      notify(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <nav
      aria-label="Controles de la llamada"
      className="flex flex-wrap justify-center gap-3 border-t border-(--call-line) px-4 py-3"
    >
      <Round
        label={isMicrophoneEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
        off={!isMicrophoneEnabled}
        onClick={() => device(localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled))}
      >
        {isMicrophoneEnabled ? <MicIcon size={22} /> : <MicOffIcon size={22} />}
      </Round>
      <Round
        label={isCameraEnabled ? 'Apagar cámara' : 'Encender cámara'}
        off={!isCameraEnabled}
        onClick={() => device(localParticipant.setCameraEnabled(!isCameraEnabled))}
      >
        {isCameraEnabled ? <VideoIcon size={22} /> : <VideoOffIcon size={22} />}
      </Round>
      {!!navigator.mediaDevices?.getDisplayMedia && (
        <Round
          label={isScreenShareEnabled ? 'Dejar de compartir' : 'Compartir pantalla'}
          on={isScreenShareEnabled}
          // Cancelar el selector del navegador no es un error que contar.
          onClick={() =>
            void localParticipant.setScreenShareEnabled(!isScreenShareEnabled).catch(() => {})
          }
        >
          <ScreenShareIcon size={22} />
        </Round>
      )}
      <Round
        label={panel === 'chat' ? 'Ver participantes' : 'Chat'}
        on={panel === 'chat'}
        onClick={() => setPanel(panel === 'chat' ? 'people' : 'chat')}
      >
        {panel === 'chat' ? <UsersIcon size={22} /> : <ChatIcon size={22} />}
      </Round>
      {host?.setRecording && (
        <Round
          label={recording ? 'Pausar grabación' : 'Grabar'}
          off={recording}
          disabled={busy === 'recording'}
          onClick={() => run('recording', () => host.setRecording!(!recording))}
        >
          {busy === 'recording' ? (
            <Spinner />
          ) : recording ? (
            <PauseIcon size={22} />
          ) : (
            <PlayIcon size={22} />
          )}
        </Round>
      )}
      <StartAudio
        label="Activar sonido"
        className="h-13 rounded-full bg-amber-200 px-4 text-sm font-semibold text-amber-950"
      />
      <button
        type="button"
        onClick={() => onLeave('left')}
        className={`h-13 rounded-full px-6 text-sm font-semibold ${
          host ? 'bg-(--call-tile)' : 'bg-red-600 text-white'
        }`}
      >
        Salir
      </button>
      {host && (
        <button
          type="button"
          disabled={busy === 'end'}
          onClick={() => {
            if (window.confirm('¿Terminar la llamada para todos?')) void run('end', host.end);
          }}
          className="h-13 rounded-full bg-red-600 px-6 text-sm font-semibold text-white disabled:opacity-60"
        >
          Terminar llamada
        </button>
      )}
    </nav>
  );
}

interface RoundProps {
  label: string;
  /** Algo apagado, o grabando: en rojo. */
  off?: boolean;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function Round({ label, off, on, disabled, onClick, children }: RoundProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex size-13 items-center justify-center rounded-full disabled:opacity-60 ${
        off ? 'bg-red-950 text-red-200' : on ? 'bg-(--call-speaking) text-black' : 'bg-(--call-tile)'
      }`}
    >
      {children}
    </button>
  );
}
