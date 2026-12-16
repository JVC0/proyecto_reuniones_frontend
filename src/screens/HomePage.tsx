import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import AddMeetingsDialog from '../components/AddMeetingsDialog';
import CallRows from '../components/CallRows';
import DayPicker from '../components/DayPicker';
import FilterSelect from '../components/FilterSelect';
import {
  CloseIcon,
  FolderIcon,
  LockIcon,
  PlusIcon,
  RefreshIcon,
  UsersIcon,
} from '../components/Icons';
import MeetingCard from '../components/MeetingCard';
import Modal from '../components/Modal';
import NewMeetingDialog from '../components/NewMeetingDialog';
import NewWorkspaceForm from '../components/NewWorkspaceForm';
import SearchInput from '../components/SearchInput';
import Spinner from '../components/Spinner';
import TagFilter from '../components/TagFilter';
import WorkspaceSettings from '../components/WorkspaceSettings';
import { isCallActive } from '../lib/calls';
import {
  filterMeetings,
  hasActiveFilters,
  isDayKey,
  isStatusFilter,
  localDayKey,
  STATUS_LABEL,
  type MeetingFilters,
} from '../lib/meetingFilters';
import { agendaDate, fetchMeetings, type Meeting } from '../lib/meetings';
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

const longDate = (d: Date) =>
  d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });

function dayLabel(date: Date) {
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (localDayKey(date) === localDayKey(now)) return 'Hoy';
  if (localDayKey(date) === localDayKey(yesterday)) return 'Ayer';
  const label = longDate(date);
  const full =
    date.getFullYear() === now.getFullYear() ? label : `${label} de ${date.getFullYear()}`;
  return full.charAt(0).toUpperCase() + full.slice(1);
}

/** La agenda: un grupo por día, de lo más reciente a lo más antiguo. */
function groupByDay(meetings: Meeting[]) {
  const groups = new Map<string, { label: string; meetings: Meeting[] }>();
  for (const m of [...meetings].sort(
    (a, b) => Date.parse(agendaDate(b)) - Date.parse(agendaDate(a)),
  )) {
    const date = new Date(agendaDate(m));
    const key = localDayKey(date);
    if (!groups.has(key)) groups.set(key, { label: dayLabel(date), meetings: [] });
    groups.get(key)!.meetings.push(m);
  }
  return [...groups].map(([key, group]) => ({ key, ...group }));
}

function SpaceLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition lg:shrink ${
        active ? 'bg-light font-semibold text-dark' : 'text-dark hover:bg-light/70'
      }`}
    >
      {children}
    </Link>
  );
}

export default function HomePage({ session, notify }: HomePageProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const userId = session.user.id;
  const { byId, workspaces, loaded: workspacesLoaded } = useWorkspaces();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  // El botón de la barra superior pide el formulario a través del historial.
  const formOpen = (location.state as { newMeeting?: boolean } | null)?.newMeeting === true;
  const { pathname, search } = location;
  const hideForm = useCallback(
    () => navigate({ pathname, search }, { replace: true, state: null }),
    [navigate, pathname, search],
  );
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
  const watchingCalls =
    state.status === 'ready' && state.meetings.some((m) => isCallActive(m.call));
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
    hideForm();
  }, [hideForm]);
  const closeAdd = useCallback(() => setAddOpen(false), []);
  const closeNewWorkspace = useCallback(() => setNewWorkspaceOpen(false), []);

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
  const meetingDays = new Set(inScope.map((m) => localDayKey(new Date(agendaDate(m)))));
  const scopeTags = countTags(inScope.map((m) => m.tags));
  const tagChips = [
    ...scopeTags,
    ...filters.tags
      .filter((t) => !scopeTags.some((s) => sameTag(s.tag, t)))
      .map((tag) => ({ tag, count: 0 })),
  ];

  const today = new Date();
  const heading =
    workspace?.name ??
    (wsFilter === PRIVATE_FILTER
      ? 'Privadas'
      : filters.day
        ? dayLabel(new Date(`${filters.day}T00:00`))
        : `Hoy, ${today.toLocaleDateString('es', { weekday: 'long' })} ${today.getDate()}`);

  const noMatches = (
    <div className="rounded-xl bg-light p-8 text-center">
      <p className="font-semibold text-dark">Ninguna reunión coincide</p>
      <p className="mt-1 text-sm text-muted">Prueba con otras palabras o quita los filtros.</p>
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
      <p className="mt-1 text-sm text-muted">
        {workspace
          ? 'Crea una reunión aquí o añade una existente con “Añadir reuniones”.'
          : 'Pulsa “Nueva reunión” para subir un audio o un vídeo, o grabarla.'}
      </p>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-start lg:gap-8 lg:py-8">
        <aside className="min-w-0 lg:w-64 lg:shrink-0">
          <div className="hidden lg:mb-6 lg:block">
            <DayPicker
              inline
              value={filters.day}
              onChange={(day) => setFilter('dia', day)}
              markedDays={meetingDays}
            />
          </div>
          <nav aria-label="Espacios de trabajo">
            <p className="hidden px-3 pb-1 font-bold text-dark lg:block">Espacios</p>
            <div className="flex gap-1 overflow-x-auto lg:flex-col">
              <SpaceLink to="/" active={!wsFilter}>
                Todas
              </SpaceLink>
              <SpaceLink to={`/?ws=${PRIVATE_FILTER}`} active={wsFilter === PRIVATE_FILTER}>
                <LockIcon size={16} />
                Privadas
              </SpaceLink>
              {workspaces.map((ws) => (
                <SpaceLink key={ws.id} to={`/?ws=${ws.id}`} active={wsFilter === ws.id}>
                  <FolderIcon size={16} className="shrink-0" />
                  <span className="max-w-40 truncate lg:max-w-none">{ws.name}</span>
                  {ws.role !== 'owner' && <UsersIcon size={14} className="shrink-0 text-muted" />}
                </SpaceLink>
              ))}
              <button
                type="button"
                onClick={() => setNewWorkspaceOpen(true)}
                className="flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-light/70"
              >
                <PlusIcon size={16} />
                Nuevo espacio
              </button>
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-52">
              <h1 className="truncate text-[28px] font-bold tracking-tight text-dark sm:text-[34px]">
                {heading}
              </h1>
              <p className="mt-0.5 text-sm text-muted">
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
          </div>

          {!wsFilter && liveCalls.length > 0 && (
            <section className="mt-5" aria-label="Llamadas en curso">
              <CallRows calls={liveCalls} notify={notify} />
            </section>
          )}

          <div role="search" className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              label="Buscar reuniones"
              value={filters.query}
              onChange={(q) => setFilter('q', q)}
              placeholder="Buscar por título"
              className="min-w-0 flex-1"
              inputClassName="bg-surface"
            />
            <div className="flex flex-wrap gap-2 sm:flex-nowrap">
              <DayPicker
                className="min-w-0 flex-1 sm:flex-none lg:hidden"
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
              (inScope.length === 0
                ? emptyState
                : visible.length === 0
                  ? noMatches
                  : groupByDay(visible).map(({ key, label, meetings }) => (
                      <section key={key} aria-labelledby={`day-${key}`} className="mt-6 first:mt-0">
                        <h2 id={`day-${key}`} className="mb-2.5 text-[17px] font-bold text-dark">
                          {label}
                        </h2>
                        {meetings.map((m) => (
                          <MeetingCard
                            key={m.id}
                            meeting={m}
                            onChanged={reload}
                            workspaceName={
                              !wsFilter && m.workspace_id ? byId(m.workspace_id)?.name : undefined
                            }
                          />
                        ))}
                      </section>
                    )))}
          </section>
        </main>
      </div>

      {formOpen && (
        <Modal title="Nueva reunión" onClose={closeForm}>
          <NewMeetingDialog
            onCancel={closeForm}
            userId={userId}
            notify={notify}
            defaultWorkspaceId={workspace?.id ?? null}
            onSubmitted={() => {
              unsavedRecording.current = false;
              hideForm();
              reload();
            }}
            onProcessed={reload}
            onUnsavedRecording={(unsaved) => {
              unsavedRecording.current = unsaved;
            }}
          />
        </Modal>
      )}

      {newWorkspaceOpen && (
        <Modal title="Nuevo espacio de trabajo" onClose={closeNewWorkspace}>
          <NewWorkspaceForm
            userId={userId}
            notify={notify}
            onCreated={(ws) => {
              setNewWorkspaceOpen(false);
              notify('Espacio creado. Añade personas para compartir sus reuniones.');
              navigate(`/?ws=${ws.id}`, { state: { openSettings: true } });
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
