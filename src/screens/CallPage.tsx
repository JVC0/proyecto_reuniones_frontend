import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import CallLobby from '../components/calls/CallLobby';
import CallRoom, { type DeviceChoices } from '../components/calls/CallRoom';
import Spinner from '../components/ui/Spinner';
import {
  endCall,
  fetchCallAccess,
  fetchCallLobby,
  openCallNow,
  type CallAccess,
  type CallLobbyInfo,
} from '../lib/calls/calls';
import { useRecording } from '../lib/calls/useRecording';
import { fetchProfile } from '../lib/account/profile';
import { supabase } from '../lib/shared/supabase';

export default function CallPage({ notify }: { notify: (text: string) => void }) {
  const meetingId = Number(useParams().id);
  const navigate = useNavigate();
  const [info, setInfo] = useState<CallLobbyInfo | null>(null);
  const [userName, setUserName] = useState('');
  const [choices, setChoices] = useState<DeviceChoices>({ mic: true, camera: true });
  const [access, setAccess] = useState<CallAccess | null>(null);
  const [joining, setJoining] = useState(false);
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const recording = useRecording({
    meetingId,
    inCall: !!access,
    autoRecord: !!info?.grabar,
    notify,
  });

  useEffect(() => {
    let active = true;
    fetchCallLobby(meetingId).then(
      (next) => active && setInfo(next),
      (err: Error) => active && setError(err.message),
    );
    supabase.auth
      .getSession()
      .then(({ data }) => (data.session ? fetchProfile(data.session.user.id) : null))
      .then(
        (profile) => active && setUserName(profile?.username ?? ''),
        () => {},
      );
    return () => {
      active = false;
    };
  }, [meetingId, attempt]);

  function retry() {
    setError(null);
    setInfo(null);
    setAttempt((n) => n + 1);
  }

  async function openNow() {
    setOpening(true);
    setNotice(null);
    try {
      await openCallNow(meetingId);
      setInfo((current) =>
        current && { ...current, status: 'en_vivo', scheduled_at: null },
      );
      notify('Llamada abierta: los invitados ya pueden unirse.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No se pudo abrir la llamada.');
    } finally {
      setOpening(false);
    }
  }

  async function join() {
    setJoining(true);
    setNotice(null);
    try {
      setAccess(await fetchCallAccess(meetingId));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No se pudo entrar en la llamada.');
    } finally {
      setJoining(false);
    }
  }

  async function end() {
    try {
      await recording.stopIfRecording();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo detener la grabación.');
    }
    await endCall(meetingId);
  }

  if (left) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
          <p className="font-semibold text-dark">Has salido de la llamada.</p>
          <p className="mt-1 text-sm text-muted">Sigue abierta hasta que la termines.</p>
          <button
            type="button"
            onClick={() => setLeft(false)}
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

  if (error || !info) {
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

  if (!access) {
    return (
      <CallLobby
        info={info}
        userName={userName}
        choices={choices}
        onChoices={setChoices}
        joining={joining}
        notice={notice}
        onJoin={() => void join()}
        onOpenNow={() => void openNow()}
        opening={opening}
      />
    );
  }

  return (
    <CallRoom
      url={access.url}
      token={access.token}
      title={access.titulo}
      choices={choices}
      inviteUrl={`${window.location.origin}${import.meta.env.BASE_URL}llamadas/${meetingId}`}
      notify={notify}
      recorder={recording}
      host={
        access.anfitrion
          ? {
              state: null,
              admit: () => Promise.resolve(),
              end,
            }
          : null
      }
      onLeave={(reason) => {
        if (reason === 'lost') {
          setAccess(null);
          setNotice('Se perdió la conexión con la llamada.');
          return;
        }
        if (reason === 'left') {
          setAccess(null);
          setLeft(true);
          return;
        }
        notify('La llamada ha terminado.');
        navigate('/', { replace: true });
      }}
    />
  );
}
