import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import CallRoom, { type DeviceChoices } from '../components/call/CallRoom';
import Spinner from '../components/Spinner';
import {
  admitGuest,
  endCall,
  fetchCallAccess,
  fetchHostState,
  inviteLink,
  setCallRecording,
  type CallAccess,
  type HostState,
} from '../lib/calls';

const POLL_MS = 3000;
const DEVICES: DeviceChoices = { mic: true, camera: true };

export default function CallPage({ notify }: { notify: (text: string) => void }) {
  const meetingId = Number(useParams().id);
  const navigate = useNavigate();
  const [access, setAccess] = useState<CallAccess | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [hostState, setHostState] = useState<HostState | null>(null);

  useEffect(() => {
    let active = true;
    fetchCallAccess(meetingId).then(
      (next) => active && setAccess(next),
      (err: Error) => active && setError(err.message),
    );
    return () => {
      active = false;
    };
  }, [meetingId, attempt]);

  const isHost = !!access?.anfitrion;
  useEffect(() => {
    if (!isHost) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      fetchHostState(meetingId)
        .then(
          (next) => {
            if (active) setHostState(next);
          },
          () => {},
        )
        .finally(() => {
          if (active) timer = setTimeout(poll, POLL_MS);
        });
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isHost, meetingId]);

  function retry() {
    setError(null);
    setAccess(null);
    setAttempt((n) => n + 1);
  }

  if (left) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
          <p className="font-semibold text-dark">Has salido de la llamada.</p>
          <p className="mt-1 text-sm text-primary">Sigue abierta hasta que la termines.</p>
          <button
            type="button"
            onClick={() => {
              setLeft(false);
              retry();
            }}
            className="mt-5 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
          >
            Volver a la llamada
          </button>
          <Link to="/" className="mt-3 block text-sm font-semibold text-primary underline">
            Ir al inicio
          </Link>
        </div>
      </div>
    );
  }

  if (error || !access) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        {error ? (
          <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
            <p className="font-semibold text-dark">No se pudo entrar en la llamada.</p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="mt-5 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
            >
              Reintentar
            </button>
            <Link to="/" className="mt-3 block text-sm font-semibold text-primary underline">
              Volver a reuniones
            </Link>
          </div>
        ) : (
          <Spinner className="text-primary" />
        )}
      </div>
    );
  }

  return (
    <CallRoom
      url={access.url}
      token={access.token}
      title={access.titulo}
      choices={DEVICES}
      inviteUrl={inviteLink(access.codigo)}
      notify={notify}
      host={
        access.anfitrion
          ? {
              state: hostState,
              admit: (requestId) =>
                admitGuest(meetingId, requestId).then(() =>
                  setHostState(
                    (s) => s && { en_espera: s.en_espera.filter((g) => g.id !== requestId) },
                  ),
                ),
              setRecording: (record) => setCallRecording(meetingId, record),
              end: () => endCall(meetingId),
            }
          : null
      }
      onLeave={(reason) => {
        if (reason === 'lost') {
          setError('Se perdió la conexión con la llamada.');
          return;
        }
        if (reason === 'left') {
          setLeft(true);
          return;
        }
        notify('La llamada ha terminado.');
        navigate('/', { replace: true });
      }}
    />
  );
}
