import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import AddMeetingsDialog from '../components/meetings/AddMeetingsDialog';
import CallRows from '../components/calls/CallRows';
import DayPicker from '../components/ui/DayPicker';
import FilterSelect from '../components/ui/FilterSelect';
import { CloseIcon, FolderIcon, PlusIcon, RefreshIcon, UsersIcon } from '../components/ui/Icons';
import MeetingCard from '../components/meetings/MeetingCard';
import Modal from '../components/ui/Modal';
import Select from '../components/ui/Select';
import NewMeetingDialog from '../components/meetings/NewMeetingDialog';
import NewWorkspaceForm from '../components/workspaces/NewWorkspaceForm';
import SearchInput from '../components/ui/SearchInput';
import Spinner from '../components/ui/Spinner';
import TagFilter from '../components/meetings/TagFilter';
import WorkspaceSettings from '../components/workspaces/WorkspaceSettings';
import WorkspaceThemesBox from '../components/workspaces/WorkspaceThemesBox';
import { isCallActive } from '../lib/calls/calls';
import {
  extractTypedDay,
  filterMeetings,
  hasActiveFilters,
  isDayKey,
  isStatusFilter,
  localDayKey,
  STATUS_LABEL,
  type MeetingFilters,
} from '../lib/meetings/meetingFilters';
import { agendaDate, fetchMeetings, MEETINGS_PAGE_SIZE, type Meeting } from '../lib/meetings/meetings';
import { useOpenCalls } from '../lib/calls/openCalls';
import { countTags, sameTag } from '../lib/meetings/tags';
import { canWriteTo, PRIVATE_FILTER, ROLE_LABEL } from '../lib/workspaces/workspaces';
import { useEnterAnimation } from '../lib/shared/useEnterAnimation';
import { useWorkspaces } from '../lib/workspaces/workspacesContext';

const MANY_WORKSPACES = 8;

interface HomePageProps {
  session: Session;
  notify: (text: string) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meetings: Meeting[]; hasMore: boolean; scope: string | null };

const longDate = (d: Date) =>
  d.toLocaleDateString('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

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
  const [loadState, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [limitFor, setLimitFor] = useState<{ scope: string | null; limit: number }>({
    scope: null,
    limit: MEETINGS_PAGE_SIZE,
  });
  const [addMeetings, setAddMeetings] = useState<Meeting[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const userId = session.user.id;
  const { byId, workspaces, loaded: workspacesLoaded } = useWorkspaces();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const formOpen = (location.state as { newMeeting?: boolean } | null)?.newMeeting === true;
  const { pathname, search } = location;
  const hideForm = useCallback(
    () => navigate({ pathname, search }, { replace: true, state: null }),
    [navigate, pathname, search],
  );
  const wsFilter = searchParams.get('ws');
  const scope = wsFilter;
  const mainRef = useEnterAnimation<HTMLElement>(scope);
  const themesRef = useEnterAnimation<HTMLDivElement>(scope);
  const state: LoadState =
    loadState.status === 'ready' && loadState.scope !== scope ? { status: 'loading' } : loadState;
  const limit = limitFor.scope === scope ? limitFor.limit : MEETINGS_PAGE_SIZE;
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
  const manyWorkspaces = workspaces.length >= MANY_WORKSPACES;
  const sidebarWorkspaces = manyWorkspaces
    ? workspaces.filter((ws, i) => i < MANY_WORKSPACES - 1 || ws.id === wsFilter)
    : workspaces;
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
    fetchMeetings(userId, limit, scope).then(
      ({ meetings, hasMore }) => {
        if (!active) return;
        setState({ status: 'ready', meetings, hasMore, scope });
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
  }, [reloadKey, userId, limit, scope]);

  const openCalls = useOpenCalls().calls;
  const liveCalls = openCalls.filter((c) => c.status === 'en_vivo');

  const watchingCalls =
    state.status === 'ready' && state.meetings.some((m) => isCallActive(m.call));
  useEffect(() => {
    if (!watchingCalls) return;
    let active = true;
    const timer = setInterval(() => {
      fetchMeetings(userId, limit, scope).then(
        ({ meetings, hasMore }) =>
          active && setState({ status: 'ready', meetings, hasMore, scope }),
        () => {},
      );
    }, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [watchingCalls, userId, limit, scope]);

  const loadMore = () => {
    setRefreshing(true);
    setLimitFor({ scope, limit: limit + MEETINGS_PAGE_SIZE });
  };

  const reload = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  };

  const unsavedRecording = useRef(false);
  const closeForm = useCallback(() => {
    if (unsavedRecording.current && !window.confirm('¿Descartar la grabación sin guardar?')) return;
    unsavedRecording.current = false;
    hideForm();
  }, [hideForm]);
  const closeAdd = useCallback(() => {
    setAddOpen(false);
    setAddMeetings(null);
  }, []);
  const openAdd = () => {
    setAddOpen(true);
    fetchMeetings(userId, 200).then(
      ({ meetings }) => setAddMeetings(meetings),
      (err: Error) => {
        setAddOpen(false);
        notify(err.message);
      },
    );
  };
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
  const onDay = filters.day || extractTypedDay(filters.query)?.day;
  // Llegan de la más nueva a la más antigua: si la última cargada ya es anterior
  // al día filtrado, las siguientes tampoco son de ese día, salvo las programadas.
  const oldest = state.status === 'ready' ? state.meetings.at(-1) : undefined;
  const moreToLoad =
    state.status === 'ready' &&
    state.hasMore &&
    (!onDay ||
      !oldest ||
      localDayKey(new Date(oldest.created_at)) >= onDay ||
      openCalls.some(
        (c) =>
          c.status === 'programada' &&
          !!c.scheduled_at &&
          localDayKey(new Date(c.scheduled_at)) === onDay &&
          !state.meetings.some((m) => m.id === c.meeting_id),
      ));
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
      <div
        className={`mx-auto flex w-full flex-1 flex-col gap-4 transition-[max-width] duration-300 px-4 py-5 sm:px-6 lg:flex-row lg:items-start lg:gap-8 lg:py-8 ${
          workspace ? 'max-w-350' : 'max-w-6xl'
        }`}
      >
        <aside className="min-w-0 lg:w-64 lg:shrink-0">
          <div className="hidden lg:mb-6 lg:block">
            <DayPicker
              inline
              value={filters.day}
              onChange={(day) => setFilter('dia', day)}
              markedDays={meetingDays}
            />
          </div>
          <div className="flex gap-2 lg:hidden">
            <Select
              aria-label="Workspace"
              value={wsFilter ?? ''}
              onChange={(id) =>
                navigate(id === 'manage' ? '/workspaces' : id ? `/?ws=${id}` : '/')
              }
              options={[
                { value: '', label: 'Todas las reuniones' },
                ...workspaces.map((ws) => ({ value: ws.id, label: ws.name })),
                ...(manyWorkspaces ? [{ value: 'manage', label: 'Ver todos los espacios…' }] : []),
              ]}
              icon={<FolderIcon size={18} className="shrink-0 text-primary" />}
              wrapperClass="min-w-0 flex-1"
              className="h-11 rounded-lg border border-accent bg-surface px-3 text-[15px] font-semibold text-dark"
            />
            <button
              type="button"
              onClick={() => setNewWorkspaceOpen(true)}
              aria-label="Nuevo espacio"
              title="Nuevo espacio"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-accent bg-surface text-primary"
            >
              <PlusIcon size={18} />
            </button>
          </div>
          <nav aria-label="Workspaces" className="hidden lg:block">
            <p className="px-3 pb-1 font-bold text-dark">Workspaces</p>
            <div className="flex gap-1 overflow-x-auto lg:flex-col">
              <SpaceLink to="/" active={!wsFilter}>
                Todas
              </SpaceLink>
              {sidebarWorkspaces.map((ws) => (
                <SpaceLink key={ws.id} to={`/?ws=${ws.id}`} active={wsFilter === ws.id}>
                  <FolderIcon size={16} className="shrink-0" />
                  <span className="max-w-40 truncate lg:max-w-none">{ws.name}</span>
                  {ws.role !== 'owner' && <UsersIcon size={14} className="shrink-0 text-muted" />}
                </SpaceLink>
              ))}
              {manyWorkspaces && (
                <Link
                  to="/workspaces"
                  className="flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-light/70"
                >
                  Ver todos ({workspaces.length})
                </Link>
              )}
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

        <main ref={mainRef} className="order-2 min-w-0 flex-1 lg:order-none">
          <div className="flex items-center gap-2 sm:flex-wrap">
            <div className="min-w-0 flex-1 sm:basis-52">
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
                onClick={openAdd}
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
                className="min-w-0 basis-full sm:flex-none sm:basis-auto lg:hidden"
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
              <div role="status">
                <span className="sr-only">Cargando reuniones…</span>
                {[0, 1, 2].map((i) => (
                  <div key={i} aria-hidden="true" className="flex gap-3 motion-safe:animate-pulse sm:gap-4">
                    <div className="mt-5 h-4 w-12 shrink-0 rounded bg-accent" />
                    <div className="w-0.5 shrink-0 bg-accent" />
                    <div className="mb-2.5 flex-1 rounded-xl border border-accent bg-surface px-4 py-5">
                      <div className="h-5 w-2/3 rounded bg-accent" />
                      <div className="mt-3 h-4 w-1/3 rounded bg-light" />
                    </div>
                  </div>
                ))}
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

            {moreToLoad && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={refreshing}
                  className="flex h-11 min-w-40 items-center justify-center rounded-lg border border-accent bg-surface px-5 text-sm font-semibold text-dark hover:bg-light disabled:opacity-60"
                >
                  {refreshing ? <Spinner className="text-primary" /> : 'Cargar más reuniones'}
                </button>
              </div>
            )}
          </section>
        </main>

        {workspace && (
          <div ref={themesRef} className="order-1 min-w-0 lg:order-none lg:sticky lg:top-4 lg:shrink-0 lg:self-start">
            <WorkspaceThemesBox workspace={workspace} />
          </div>
        )}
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
            inviteMembers
            onCreated={(ws) => {
              setNewWorkspaceOpen(false);
              navigate(`/?ws=${ws.id}`);
            }}
          />
        </Modal>
      )}

      {addOpen && workspace && addMeetings && (
        <Modal title={`Añadir reuniones a ${workspace.name}`} onClose={closeAdd}>
          <AddMeetingsDialog
            workspace={workspace}
            userId={userId}
            meetings={addMeetings}
            notify={notify}
            onDone={() => {
              closeAdd();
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
