import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react';
import { Link, useParams } from 'react-router';
import CallRoom, { type DeviceChoices } from '../components/call/CallRoom';
import DevicePreview from '../components/call/DevicePreview';
import Spinner from '../components/Spinner';
import {
  endTestCall,
  fetchEntryStatus,
  fetchGuestCall,
  fetchTestCalls,
  inviteLink,
  requestEntry,
  TEST_SERVER,
  type EntryStatus,
  type GuestCallInfo,
} from '../lib/calls';
import { fetchProfile } from '../lib/profile';
import { supabase } from '../lib/supabase';

interface StoredRequest {
  id: string;
  secret: string;
  name: string;
}

type Phase =
  | { step: 'lobby' }
  | { step: 'waiting' }
  | { step: 'joined'; url: string; token: string }
  | { step: 'over'; text: string; retry: boolean };

const POLL_MS = 3000;

// La solicitud se guarda para que recargar la página no obligue a pedir entrar otra vez.
const storageKey = (code: string) => `guest-call:${code}`;

function readStored(code: string): StoredRequest | null {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(code)) ?? 'null') as StoredRequest | null;
  } catch {
    return null;
  }
}

function store(code: string, request: StoredRequest | null) {
  try {
    if (request) sessionStorage.setItem(storageKey(code), JSON.stringify(request));
    else sessionStorage.removeItem(storageKey(code));
  } catch {}
}

// Solo en modo de prueba: el anfitrión entra por la misma página que los
// invitados, así que hay que reconocerlo por su correo.
async function isTestHost(code: string): Promise<boolean> {
  if (!TEST_SERVER) return false;
  const [calls, { data }] = await Promise.all([fetchTestCalls(), supabase.auth.getSession()]);
  const call = calls.find((c) => c.code === code);
  return !!call && call.host_email === data.session?.user.email?.toLowerCase();
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export default function GuestPage({ notify }: { notify: (text: string) => void }) {
  const { codigo = '' } = useParams();
  const [info, setInfo] = useState<GuestCallInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [request, setRequest] = useState(() => readStored(codigo));
  const [phase, setPhase] = useState<Phase>(() => ({ step: request ? 'waiting' : 'lobby' }));
  const [name, setName] = useState(request?.name ?? '');
  const [signedIn, setSignedIn] = useState(false);
  const [testHost, setTestHost] = useState(false);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [choices, setChoices] = useState<DeviceChoices>({ mic: true, camera: true });

  useEffect(() => {
    let active = true;
    // Se esperan los dos para no enseñar al anfitrión la pantalla de invitado.
    Promise.all([fetchGuestCall(codigo), isTestHost(codigo)]).then(
      ([call, host]) => {
        if (!active) return;
        setTestHost(host);
        setInfo(call);
      },
      (err: Error) => active && setLoadError(err.message),
    );
    return () => {
      active = false;
    };
  }, [codigo, attempt]);

  // Con sesión iniciada se propone el nombre de usuario; se puede cambiar.
  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSignedIn(!!data.session);
        return data.session ? fetchProfile(data.session.user.id) : null;
      })
      .then(
        (profile) => {
          if (active && profile?.username) setName((typed) => typed || profile.username);
        },
        () => {},
      );
    return () => {
      active = false;
    };
  }, []);

  // Sin servidor de llamadas nadie cierra la sala: se mira si el anfitrión terminó.
  const inTestRoom = !!TEST_SERVER && phase.step === 'joined';
  useEffect(() => {
    if (!inTestRoom) return;
    let active = true;
    const check = async () => {
      const call = (await fetchTestCalls()).find((c) => c.code === codigo);
      if (!active || !call) return;
      if (call.status === 'terminada') {
        forget();
        setPhase({ step: 'over', text: 'La llamada ha terminado.', retry: false });
      }
    };
    void check();
    const timer = setInterval(() => void check().catch(() => {}), POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // forget solo usa setters estables y el código de la URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inTestRoom, codigo]);

  function forget() {
    store(codigo, null);
    setRequest(null);
  }

  function apply(status: EntryStatus) {
    if (status.estado === 'admitido' && status.url && status.token) {
      setPhase({ step: 'joined', url: status.url, token: status.token });
    } else if (status.estado === 'rechazado') {
      forget();
      setPhase({ step: 'over', text: 'El organizador no ha aceptado tu entrada.', retry: false });
    } else if (status.estado === 'terminada') {
      forget();
      setPhase({ step: 'over', text: 'La llamada ha terminado.', retry: false });
    }
  }

  const waiting = phase.step === 'waiting';
  useEffect(() => {
    if (!waiting || !request) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      fetchEntryStatus(codigo, request.id, request.secret)
        .then(
          (status) => {
            if (active) apply(status);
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
    // apply solo usa setters estables y el código de la URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, request, codigo]);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim() || (!consent && !testHost)) return;
    setSending(true);
    try {
      const result = await requestEntry(codigo, name.trim());
      const next = { id: result.solicitud_id, secret: result.secreto, name: name.trim() };
      store(codigo, next);
      setRequest(next);
      setPhase({ step: 'waiting' });
      apply(result);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo pedir la entrada.');
    } finally {
      setSending(false);
    }
  }

  if (phase.step === 'joined') {
    return (
      <CallRoom
        url={phase.url}
        token={phase.token}
        title={info?.titulo ?? 'Llamada'}
        choices={choices}
        host={
          testHost
            ? { state: null, admit: async () => {}, end: () => endTestCall(codigo) }
            : null
        }
        inviteUrl={inviteLink(codigo)}
        startedAt={info?.iniciada_ms}
        notify={notify}
        onLeave={(reason) => {
          if (reason === 'ended') forget();
          const text = {
            ended: 'La llamada ha terminado.',
            lost: 'Se perdió la conexión.',
            left: 'Has salido de la llamada.',
          }[reason];
          setPhase({ step: 'over', text, retry: reason !== 'ended' });
        }}
      />
    );
  }

  if (phase.step === 'over') {
    return (
      <Shell>
        <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
          <p className="font-semibold text-dark">{phase.text}</p>
          {phase.retry && (
            <button
              type="button"
              onClick={() => setPhase({ step: request ? 'waiting' : 'lobby' })}
              className="mt-5 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
            >
              Volver a la llamada
            </button>
          )}
          {signedIn && (
            <Link to="/" className="mt-3 block text-sm font-semibold text-primary underline">
              Ir al inicio
            </Link>
          )}
        </div>
      </Shell>
    );
  }

  if (loadError || info?.estado === 'terminada' || info?.estado === 'procesando') {
    return (
      <Shell>
        <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
          <p className="font-semibold text-dark">{loadError ?? 'La llamada ha terminado.'}</p>
          {loadError && (
            <button
              type="button"
              onClick={() => {
                setLoadError(null);
                setAttempt((n) => n + 1);
              }}
              className="mt-5 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
            >
              Reintentar
            </button>
          )}
          {signedIn && (
            <Link to="/" className="mt-3 block text-sm font-semibold text-primary underline">
              Ir al inicio
            </Link>
          )}
        </div>
      </Shell>
    );
  }

  if (!info) {
    return (
      <Shell>
        <Spinner className="text-primary" />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex w-full max-w-5xl flex-col gap-8 lg:flex-row lg:items-center lg:gap-10">
        <div className="min-w-0 lg:flex-[1.2]">
          <DevicePreview value={choices} onChange={setChoices} initials={initialsOf(name)} />
        </div>

        <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4 lg:flex-1">
          <div>
            <p className="text-sm text-muted">
              {testHost
                ? 'Tú organizas'
                : info.anfitrion
                  ? `${info.anfitrion} te invitó a`
                  : 'Vas a entrar en'}
            </p>
            <h1 className="mt-1 wrap-break-word text-3xl font-bold text-dark">{info.titulo}</h1>
            {info.dentro.length > 0 && (
              <p className="mt-2 text-sm text-muted">Ya están dentro: {info.dentro.join(', ')}</p>
            )}
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-semibold text-dark">
            Tu nombre
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              autoComplete="name"
              required
              disabled={waiting}
              className="h-12 rounded-lg border border-accent bg-surface px-3 text-base font-normal text-dark outline-hidden focus:border-2 focus:border-primary disabled:opacity-60"
            />
          </label>

          {!testHost && (
            <>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm leading-relaxed text-amber-950">
                <b>
                  {!info.grabar
                    ? 'Esta llamada puede grabarse y transcribirse.'
                    : info.transcribir
                      ? 'Esta llamada se grabará y transcribirá.'
                      : 'Esta llamada se grabará.'}
                </b>{' '}
                La grabación y el texto quedan guardados para el organizador.
              </div>

              {!waiting && (
                <label className="flex cursor-pointer items-start gap-2.5 text-base text-dark">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 size-5 shrink-0 accent-primary"
                  />
                  {info.grabar_video
                    ? 'Acepto que se grabe mi audio y vídeo'
                    : 'Acepto que se grabe mi audio'}
                </label>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={(!consent && !testHost) || !name.trim() || sending || waiting}
            className="flex h-13 items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-on-primary transition active:scale-[0.99] disabled:opacity-60"
          >
            {(waiting || sending) && <Spinner />}
            {waiting
              ? 'Esperando a que te admitan…'
              : info.sala_espera
                ? 'Pedir para entrar'
                : 'Entrar'}
          </button>
          {!testHost && (
            <p className="text-center text-sm text-muted" role="status">
              {info.sala_espera
                ? 'El organizador te dejará entrar en un momento. No necesitas cuenta.'
                : 'No necesitas cuenta.'}
            </p>
          )}
          {waiting && (
            <button
              type="button"
              onClick={() => {
                forget();
                setPhase({ step: 'lobby' });
              }}
              className="text-sm font-semibold text-primary underline"
            >
              Cancelar la solicitud
            </button>
          )}
        </form>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center gap-3 px-5 py-4 sm:px-8">
        <span className="font-display text-xl font-bold tracking-tight text-dark">Reuniones</span>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-10">{children}</main>
    </div>
  );
}
