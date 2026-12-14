import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import AddMeetingsDialog from '../components/AddMeetingsDialog';
import CallRows from '../components/CallRows';
import DayPicker from '../components/DayPicker';
import FilterSelect from '../components/FilterSelect';
import {
  CloseIcon,
  FolderIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  UsersIcon,
} from '../components/Icons';
import MeetingCard from '../components/MeetingCard';
import Modal from '../components/Modal';
import { PanelMoreLink, WorkspacePanel } from '../components/WorkspacePanel';
import NewMeetingDialog from '../components/NewMeetingDialog';
import Spinner from '../components/Spinner';
import TagFilter from '../components/TagFilter';
import WorkspaceSettings from '../components/WorkspaceSettings';
import {
  filterMeetings,
  hasActiveFilters,
  isDayKey,
  isStatusFilter,
  localDayKey,
  STATUS_LABEL,
  type MeetingFilters,
} from '../lib/meetingFilters';
import { isCallActive } from '../lib/calls';
import { fetchMeetings, type Meeting } from '../lib/meetings';
import { useOpenCalls } from '../lib/openCalls';
import { countTags, sameTag } from '../lib/tags';
import { canWriteTo, PRIVATE_FILTER, ROLE_LABEL } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface HomePageProps {
  session: Session;
  notify: (text: string) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meetings: Meeting[] };

const PREVIEW_ROWS = 3;

function groupByWorkspace(meetings: Meeting[], workspaceOrder: string[]) {
  const groups = new Map<string, Meeting[]>();
  for (const key of [PRIVATE_FILTER, ...workspaceOrder]) groups.set(key, []);
  for (const m of meetings) {
    const key = m.workspace_id ?? PRIVATE_FILTER;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  return [...groups]
    .filter(([, list]) => list.length > 0)
    .map(([key, list]) => ({ key, meetings: list }));
}

export default function HomePage({ session, notify }: HomePageProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const userId = session.user.id;
  const { byId, workspaces, loaded: workspacesLoaded } = useWorkspaces();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const wsFilter = searchParams.get('ws');
  const statusParam = searchParams.get('estado');
  const dayParam = searchParams.get('dia');
  const filters: MeetingFilters = {
    query: searchParams.get('q') ?? '',
    status: isStatusFilter(statusParam) ? statusParam : 'all',
    day: isDayKey(dayParam) ? dayParam : '',
    tags: searchParams.getAll('tag'),
  };
  const setFilter = (key: 'q' | 'estado' | 'dia', value: string, defaultValue = '') =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === defaultValue) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  const clearFilters = () =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        ['q', 'estado', 'dia', 'tag'].forEach((k) => next.delete(k));
        return next;
      },
      { replace: true },
    );
  const toggleTag = (tag: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const current = next.getAll('tag');
        next.delete('tag');
        const without = current.filter((t) => !sameTag(t, tag));
        (without.length === current.length ? [...current, tag] : without).forEach((t) =>
          next.append('tag', t),
        );
        return next;
      },
      { replace: true },
    );
  const clearTags = () =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('tag');
        return next;
      },
      { replace: true },
    );
  const filtering = hasActiveFilters(filters);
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

  const liveCalls = useOpenCalls().calls.filter((c) => c.status === 'en_vivo');

  // Con una llamada en curso o transcribiéndose, la lista se pone al día sola.
  const watchingCalls = state.status === 'ready' && state.meetings.some((m) => isCallActive(m.call));
  useEffect(() => {
    if (!watchingCalls) return;
    let active = true;
    const timer = setInterval(() => {
      // Un fallo suelto deja la lista como está; el siguiente intento la actualiza.
      fetchMeetings(userId).then(
        (meetings) => active && setState({ status: 'ready', meetings }),
        () => {},
      );
    }, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [watchingCalls, userId]);

  const reload = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  };

  const unsavedRecording = useRef(false);
  // A stray tap outside the dialog must not throw a recorded meeting away.
  const closeForm = useCallback(() => {
    if (unsavedRecording.current && !window.confirm('¿Descartar la grabación sin guardar?')) return;
    unsavedRecording.current = false;
    setFormOpen(false);
  }, []);
  const closeAdd = useCallback(() => setAddOpen(false), []);

  if (wsFilter && wsFilter !== PRIVATE_FILTER && workspacesLoaded && !workspace) {
    return <Navigate to="/" replace />;
  }

  const inScope =
    state.status !== 'ready'
      ? []
      : wsFilter === PRIVATE_FILTER
        ? state.meetings.filter((m) => !m.workspace_id)
        : workspace
          ? state.meetings.filter((m) => m.workspace_id === workspace.id)
          : state.meetings;
  const visible = filterMeetings(inScope, filters);
  const meetingDays = new Set(inScope.map((m) => localDayKey(new Date(m.created_at))));
  const scopeTags = countTags(inScope.map((m) => m.tags));
  const tagChips = [
    ...scopeTags,
    ...filters.tags
      .filter((t) => !scopeTags.some((s) => sameTag(s.tag, t)))
      .map((tag) => ({ tag, count: 0 })),
  ];

  const heading = workspace?.name ?? (wsFilter === PRIVATE_FILTER ? 'Privadas' : 'Mis reuniones');

  const noMatches = (
    <div className="rounded-xl bg-light p-8 text-center">
      <p className="font-semibold text-dark">Ninguna reunión coincide</p>
      <p className="mt-1 text-sm text-primary">Prueba con otras palabras o quita los filtros.</p>
      <button
        type="button"
        onClick={clearFilters}
        className="mt-4 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
      >
        Quitar filtros
      </button>
    </div>
  );

  const emptyState = (
    <div className="rounded-xl bg-light p-8 text-center">
      <p className="font-semibold text-dark">Todavía no hay reuniones</p>
      <p className="mt-1 text-sm text-primary">
        {workspace
          ? 'Crea una reunión aquí o añade una existente con “Añadir reuniones”.'
          : 'Pulsa “Nueva reunión” para subir un audio o un vídeo, o grabarla.'}
      </p>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-52">
            <h1 className="truncate text-3xl font-bold text-dark sm:text-4xl">
              {heading}
            </h1>
            <p className="mt-0.5 text-sm text-primary">
              {state.status === 'ready'
                ? filtering
                  ? `${visible.length} de ${inScope.length} ${inScope.length === 1 ? 'reunión' : 'reuniones'}`
                  : `${visible.length} ${visible.length === 1 ? 'reunión' : 'reuniones'}`
                : 'Transcripciones y resúmenes'}
              {workspace && `, ${ROLE_LABEL[workspace.role].toLowerCase()}`}
            </p>
          </div>
          {workspace && canWriteTo(workspace) && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              disabled={state.status !== 'ready'}
              title="Añadir reuniones existentes a este espacio"
              className="flex h-11 items-center gap-1.5 rounded-lg border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark transition active:scale-[0.98] disabled:opacity-60"
            >
              <FolderIcon size={18} />
              <span className="hidden sm:inline">Añadir reuniones</span>
            </button>
          )}
          {workspace && (
            <button
              type="button"
              onClick={() => setSettingsFor(workspace.id)}
              className="flex h-11 items-center gap-1.5 rounded-lg border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark transition active:scale-[0.98]"
            >
              <UsersIcon size={18} />
              <span className="hidden sm:inline">Miembros</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Actualizar reuniones"
            onClick={reload}
            disabled={refreshing}
            className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-accent/40 disabled:opacity-60"
          >
            <RefreshIcon size={22} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="flex h-11 items-center gap-1.5 rounded-lg bg-primary pl-3 pr-4 text-sm font-semibold text-on-primary shadow-sm transition active:scale-[0.98]"
          >
            <PlusIcon size={20} />
            Nueva reunión
          </button>
        </div>

        {!wsFilter && (
          <section className="mt-5" aria-labelledby="live-calls">
            <h2 id="live-calls" className="mb-2 text-lg font-semibold text-dark">
              Llamadas en curso
            </h2>
            {liveCalls.length > 0 ? (
              <CallRows calls={liveCalls} notify={notify} />
            ) : (
              <p className="rounded-xl border border-accent bg-surface px-4 py-3 text-sm text-primary">
                No hay llamadas en curso.
              </p>
            )}
          </section>
        )}

        <div role="search" className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar reuniones</span>
            <SearchIcon
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-primary"
            />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => setFilter('q', e.target.value)}
              placeholder="Buscar por título, texto o fecha (30/11/2026)…"
              className="h-11 w-full rounded-lg border border-accent bg-background pl-10 pr-3 text-base text-dark outline-hidden placeholder:text-primary/70 focus:border-2 focus:border-primary"
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:flex-nowrap">
            <DayPicker
              value={filters.day}
              onChange={(day) => setFilter('dia', day)}
              markedDays={meetingDays}
            />
            <TagFilter
              options={tagChips}
              selected={filters.tags}
              onToggle={toggleTag}
              onClear={clearTags}
            />
            <FilterSelect
              label="Filtrar por estado"
              value={filters.status}
              defaultValue="all"
              options={STATUS_LABEL}
              onChange={(v) => setFilter('estado', v, 'all')}
            />
            {filtering && (
              <button
                type="button"
                onClick={clearFilters}
                aria-label="Quitar filtros"
                title="Quitar filtros"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary active:bg-accent/40"
              >
                <CloseIcon size={20} />
              </button>
            )}
          </div>
        </div>

        <section className="mt-6" aria-label="Reuniones">
          {state.status === 'loading' && (
            <div className="flex justify-center py-16">
              <Spinner className="text-primary" />
            </div>
          )}

          {state.status === 'error' && (
            <div className="rounded-xl bg-light p-6 text-center">
              <p className="text-dark">No se pudieron cargar las reuniones.</p>
              <p className="mt-1 text-sm text-red-700">{state.message}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-4 h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary"
              >
                Reintentar
              </button>
            </div>
          )}

          {state.status === 'ready' &&
            (wsFilter ? (
              <WorkspacePanel
                id="meetings-current"
                title={heading}
                hideTitle
                href={`/?ws=${wsFilter}`}
                icon={wsFilter === PRIVATE_FILTER ? 'lock' : 'folder'}
                badge={
                  filtering
                    ? `${visible.length} de ${inScope.length}`
                    : `${inScope.length} ${inScope.length === 1 ? 'reunión' : 'reuniones'}`
                }
              >
                {inScope.length === 0 ? (
                  emptyState
                ) : visible.length === 0 ? (
                  noMatches
                ) : (
                  <div className="overflow-hidden rounded-xl border border-accent bg-surface">
                    {visible.map((m) => (
                      <MeetingCard key={m.id} meeting={m} />
                    ))}
                  </div>
                )}
              </WorkspacePanel>
            ) : inScope.length === 0 ? (
              emptyState
            ) : visible.length === 0 ? (
              noMatches
            ) : (
              groupByWorkspace(visible, workspaces.map((w) => w.id)).map(({ key, meetings }) => {
                const isPrivate = key === PRIVATE_FILTER;
                const name = isPrivate ? 'Privadas' : (byId(key)?.name ?? 'Compartidas contigo');
                const href = `/?ws=${key}`;
                return (
                  <WorkspacePanel
                    key={key}
                    id={`meetings-${key}`}
                    title={name}
                    href={href}
                    icon={isPrivate ? 'lock' : 'folder'}
                    badge={`${meetings.length} ${meetings.length === 1 ? 'reunión' : 'reuniones'}`}
                  >
                    <div className="overflow-hidden rounded-xl border border-accent bg-surface">
                      {(filtering ? meetings : meetings.slice(0, PREVIEW_ROWS)).map((m) => (
                        <MeetingCard key={m.id} meeting={m} />
                      ))}
                    </div>
                    {!filtering && meetings.length > PREVIEW_ROWS && (
                      <PanelMoreLink href={href} count={meetings.length}>
                        Ver las {meetings.length} reuniones de {name}
                      </PanelMoreLink>
                    )}
                  </WorkspacePanel>
                );
              })
            ))}
        </section>
      </main>

      {formOpen && (
        <Modal title="Nueva reunión" onClose={closeForm}>
          <NewMeetingDialog
            onCancel={closeForm}
            userId={userId}
            notify={notify}
            defaultWorkspaceId={workspace?.id ?? null}
            onSubmitted={() => {
              unsavedRecording.current = false;
              setFormOpen(false);
              reload();
            }}
            onProcessed={reload}
            onUnsavedRecording={(unsaved) => {
              unsavedRecording.current = unsaved;
            }}
          />
        </Modal>
      )}

      {addOpen && workspace && state.status === 'ready' && (
        <Modal title={`Añadir reuniones a ${workspace.name}`} onClose={closeAdd}>
          <AddMeetingsDialog
            workspace={workspace}
            userId={userId}
            meetings={state.meetings}
            notify={notify}
            onDone={() => {
              setAddOpen(false);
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
