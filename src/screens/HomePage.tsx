import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { PlusIcon, RefreshIcon, UsersIcon } from '../components/Icons';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';
import MeetingCard from '../components/MeetingCard';
import NewMeetingForm from '../components/NewMeetingForm';
import WorkspaceSettings from '../components/WorkspaceSettings';
import { fetchMeetings, type Meeting } from '../lib/meetings';
import { PRIVATE_FILTER, ROLE_LABEL } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface HomePageProps {
  session: Session;
  notify: (text: string) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meetings: Meeting[] };

export default function HomePage({ session, notify }: HomePageProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const userId = session.user.id;
  const { byId, loaded: workspacesLoaded } = useWorkspaces();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const wsFilter = searchParams.get('ws');
  const workspace = wsFilter && wsFilter !== PRIVATE_FILTER ? byId(wsFilter) : undefined;


  const openSettingsOnArrival =
    (location.state as { openSettings?: boolean } | null)?.openSettings === true;
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const settingsOpen =
    !!workspace &&
    (settingsFor === workspace.id || (openSettingsOnArrival && dismissedKey !== location.key));
  const navKey = location.key;
  const closeSettings = useCallback(() => {
    setSettingsFor(null);
    setDismissedKey(navKey);
  }, [navKey]);

  useEffect(() => {
    let active = true;
    fetchMeetings(userId).then(
      (meetings) => {
        if (!active) return;
        setState({ status: 'ready', meetings });
        setRefreshing(false);
      },
      (err: Error) => {
        if (!active) return;
        setState({ status: 'error', message: err.message });
        setRefreshing(false);
      },
    );
    return () => {
      active = false;
    };
  }, [reloadKey, userId]);

  const reload = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  };

  const closeForm = useCallback(() => setFormOpen(false), []);

  if (wsFilter && wsFilter !== PRIVATE_FILTER && workspacesLoaded && !workspace) {
    return <Navigate to="/" replace />;
  }

  const visible =
    state.status !== 'ready'
      ? []
      : wsFilter === PRIVATE_FILTER
        ? state.meetings.filter((m) => !m.workspace_id)
        : workspace
          ? state.meetings.filter((m) => m.workspace_id === workspace.id)
          : state.meetings;

  const heading = workspace?.name ?? (wsFilter === PRIVATE_FILTER ? 'Privadas' : 'Mis reuniones');

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-tight text-dark sm:text-[28px]">
              {heading}
            </h1>
            <p className="mt-0.5 text-sm text-primary">
              {state.status === 'ready'
                ? `${visible.length} ${visible.length === 1 ? 'reunión' : 'reuniones'}`
                : 'Transcripciones y resúmenes'}
              {workspace && ` · ${ROLE_LABEL[workspace.role]}`}
            </p>
          </div>
          {workspace && (
            <button
              type="button"
              onClick={() => setSettingsFor(workspace.id)}
              className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark transition active:scale-[0.98]"
            >
              <UsersIcon size={18} />
              <span className="hidden sm:inline">Miembros</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Refresh meetings"
            onClick={reload}
            disabled={refreshing}
            className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-accent/40 disabled:opacity-60"
          >
            <RefreshIcon size={22} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary pl-3 pr-4 text-sm font-semibold text-on-primary shadow-sm transition active:scale-[0.98]"
          >
            <PlusIcon size={20} />
            New meeting
          </button>
        </div>

        <section className="mt-6" aria-label="Meetings">
          {state.status === 'loading' && (
            <div className="flex justify-center py-16">
              <Spinner className="text-primary" />
            </div>
          )}

          {state.status === 'error' && (
            <div className="rounded-3xl bg-light p-6 text-center">
              <p className="text-dark">Could not load the meetings.</p>
              <p className="mt-1 text-sm text-red-700">{state.message}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-4 h-11 rounded-[14px] bg-primary px-5 text-sm font-semibold text-on-primary"
              >
                Try again
              </button>
            </div>
          )}

          {state.status === 'ready' && visible.length === 0 && (
            <div className="rounded-3xl bg-light p-8 text-center">
              <p className="font-semibold text-dark">No transcriptions</p>
              <p className="mt-1 text-sm text-primary">
                {workspace
                  ? 'Crea una reunión aquí o compártela desde su página para que aparezca en este espacio.'
                  : 'Tap “New meeting” to upload or record your first one.'}
              </p>
            </div>
          )}

          {state.status === 'ready' && visible.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((m) => (
                <MeetingCard
                  key={m.id}
                  meeting={m}
                  workspaceName={workspace ? undefined : byId(m.workspace_id)?.name}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {formOpen && (
        <Modal title="New meeting" onClose={closeForm}>
          <NewMeetingForm
            userId={userId}
            notify={notify}
            defaultWorkspaceId={workspace?.id ?? null}
            onSubmitted={() => {
              setFormOpen(false);
              reload();
            }}
          />
        </Modal>
      )}

      {settingsOpen && workspace && (
        <Modal title="Espacio de trabajo" onClose={closeSettings}>
          <WorkspaceSettings
            workspace={workspace}
            currentUserId={userId}
            notify={notify}
            onGone={() => {
              closeSettings();
              reload();
              navigate('/', { replace: true });
            }}
          />
        </Modal>
      )}

    </div>
  );
}
