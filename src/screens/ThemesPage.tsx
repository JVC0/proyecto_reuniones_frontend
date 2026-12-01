import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import {
  ChevronRightIcon,
  PlusIcon,
  RefreshIcon,
  TagIcon,
} from '../components/Icons';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import { PanelMoreLink, WorkspacePanel } from '../components/WorkspacePanel';
import { previewDisplay } from '../lib/preview';
import {
  fetchRecurringThemes,
  fetchStoredThemes,
  type RecurringTheme,
  type RecurringThemeMeeting,
} from '../lib/backend';
import { formatDate } from '../lib/format';
import { fetchWorkspaceMeetingCounts, ROLE_LABEL, type Workspace } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

const MIN_MEETINGS = 2;

type ThemesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      themes: RecurringTheme[];
      refreshing: boolean;
      backendError?: string;
    };

const meetingLink = (meetingId: number, quote?: string) =>
  quote ? `/reuniones/${meetingId}?cita=${encodeURIComponent(quote)}` : `/reuniones/${meetingId}`;

const CARD_MEETINGS = 2;

const meetingName = (m: RecurringThemeMeeting) => m.titulo?.trim() || `Reunión #${m.id}`;

function ThemeCard({ theme, className = 'flex' }: { theme: RecurringTheme; className?: string }) {
  const [open, setOpen] = useState(false);
  const closeModal = useCallback(() => setOpen(false), []);
  const shown = theme.meetings.slice(0, CARD_MEETINGS);
  const hidden = theme.meetings.length - shown.length;

  return (
    <article
      className={`${className} flex-col rounded-3xl bg-light p-5 shadow-[0_8px_20px_rgba(79,65,16,0.12)]`}
    >
      <div className="flex items-start gap-3">
        <h3 className="min-w-0 flex-1 wrap-break-word text-lg font-bold text-dark">{theme.name}</h3>
        <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary">
          {theme.count} {theme.count === 1 ? 'reunión' : 'reuniones'}
        </span>
      </div>

      {shown.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 border-t border-accent/60 pt-3">
          {shown.map((m) => (
            <li key={m.id}>
              <Link
                to={meetingLink(m.id, m.evidence[0])}
                title={m.evidence[0] ? 'Ir a donde se menciona en la transcripción' : undefined}
                className="flex items-baseline gap-2 rounded-lg px-2 py-1.5 text-sm text-dark transition hover:bg-accent/30"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{meetingName(m)}</span>
                {m.created_at && (
                  <time dateTime={m.created_at} className="shrink-0 text-xs text-primary">
                    {formatDate(m.created_at)}
                  </time>
                )}
              </Link>
            </li>
          ))}
          {hidden > 0 && (
            <li className="px-2 pt-0.5">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={`Ver ${hidden} ${hidden === 1 ? 'reunión más' : 'reuniones más'}`}
                title={`${hidden} ${hidden === 1 ? 'reunión más' : 'reuniones más'}`}
                className="flex h-7 items-center gap-1 rounded-full bg-accent/60 px-2.5 text-xs font-semibold text-dark transition hover:bg-accent"
              >
                <PlusIcon size={14} />
                {hidden}
              </button>
            </li>
          )}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-auto flex h-9 items-center gap-1 self-start rounded-lg px-2 pt-2 text-sm font-semibold text-primary transition hover:bg-accent/30"
      >
        Más detalles
        <ChevronRightIcon size={16} />
      </button>

      {open && (
        <Modal title={theme.name} onClose={closeModal} size="lg">
          <ThemeDetails theme={theme} />
        </Modal>
      )}
    </article>
  );
}

function ThemeDetails({ theme }: { theme: RecurringTheme }) {
  return (
    <div className="flex flex-col gap-5">
      <span className="self-start rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary">
        Aparece en {theme.count} {theme.count === 1 ? 'reunión' : 'reuniones'}
      </span>

      {theme.description && (
        <section>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
            Descripción
          </h3>
          <p className="text-base leading-relaxed text-dark">{theme.description}</p>
        </section>
      )}

      {theme.meetings.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
            Dónde se menciona
          </h3>
          <ul className="flex flex-col gap-3">
            {theme.meetings.map((m) => (
              <li key={m.id} className="rounded-2xl border border-accent/70 bg-background p-3">
                <Link
                  to={meetingLink(m.id, m.evidence[0])}
                  className="flex items-baseline gap-2 rounded-lg px-1 text-dark hover:underline"
                >
                  <span className="min-w-0 flex-1 truncate font-semibold">{meetingName(m)}</span>
                  {m.created_at && (
                    <time dateTime={m.created_at} className="shrink-0 text-xs text-primary">
                      {formatDate(m.created_at)}
                    </time>
                  )}
                </Link>

                {m.evidence.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {m.evidence.map((quote, i) => (
                      <li key={i}>
                        <Link
                          to={meetingLink(m.id, quote)}
                          title="Ir a este momento de la transcripción"
                          className="group flex items-center gap-2 rounded-xl border-l-[3px] border-primary bg-light/70 py-2 pl-3 pr-2 text-sm text-dark transition hover:bg-light"
                        >
                          <span className="min-w-0 flex-1 italic">«{quote}»</span>
                          <ChevronRightIcon
                            size={16}
                            className="shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function WorkspaceThemes({
  workspace,
  reloadKey,
  showHeading,
}: {
  workspace: Workspace;
  reloadKey: number;
  showHeading: boolean;
}) {
  const [result, setResult] = useState<{ key: string; state: ThemesState } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const headingId = `ws-${workspace.id}`;
  const wsThemesLink = `/temas?ws=${workspace.id}`;
  const requestKey = `${workspace.id}:${reloadKey}:${retryKey}`;
  const state: ThemesState =
    result?.key === requestKey ? result.state : { status: 'loading' };

  useEffect(() => {
    let active = true;
    const show = (next: ThemesState) => {
      if (active) setResult({ key: requestKey, state: next });
    };

    let live = false;
    const stored = fetchStoredThemes(workspace.id).then(
      (themes) => {
        if (!live && themes.length > 0) show({ status: 'ready', themes, refreshing: true });
        return themes;
      },
      (err: Error) => {
        console.warn('No se pudieron leer los temas guardados:', err);
        return null;
      },
    );

    fetchRecurringThemes(workspace.id).then(
      (themes) => {
        live = true;
        show({ status: 'ready', themes, refreshing: false });
      },
      async (err: Error) => {
        const saved = await stored;
        if (saved === null) {
          show({ status: 'error', message: err.message });
        } else {
          show({ status: 'ready', themes: saved, refreshing: false, backendError: err.message });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [workspace.id, requestKey]);

  const content = (
    <>
      {state.status === 'ready' && state.backendError && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-accent bg-background px-4 py-3 text-sm text-dark"
        >
          <p className="min-w-0 flex-1">
            No se pudo conectar con el servidor. Se muestran los temas guardados; los de
            reuniones nuevas aparecerán cuando vuelva a estar disponible.
          </p>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            title={state.backendError}
            className="h-9 shrink-0 rounded-xl border-[1.5px] border-primary px-3 text-sm font-semibold text-dark transition hover:bg-light"
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="flex justify-center py-8">
          <Spinner className="text-primary" />
        </div>
      )}

      {state.status === 'error' && (
        <div className="rounded-3xl bg-light p-6 text-center">
          <p className="text-dark">No se pudieron cargar los temas.</p>
          <p className="mt-1 text-sm text-red-700">{state.message}</p>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            className="mt-4 h-11 rounded-[14px] bg-primary px-5 text-sm font-semibold text-on-primary"
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && state.themes.length === 0 && (
        <div className="rounded-3xl bg-light p-6 text-center">
          <p className="font-semibold text-dark">Sin temas recurrentes</p>
          <p className="mt-1 text-sm text-primary">
            Aquí aparecerán los temas que se repitan en al menos 2 reuniones de este espacio.
          </p>
        </div>
      )}

      {state.status === 'ready' && state.themes.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.themes.map((t, i) => (
              <ThemeCard
                key={t.id}
                theme={t}
                className={showHeading ? previewDisplay(i) : undefined}
              />
            ))}
          </div>

          {showHeading && (
            <PanelMoreLink href={wsThemesLink} count={state.themes.length}>
              Ver los {state.themes.length} temas de {workspace.name}
            </PanelMoreLink>
          )}
        </>
      )}
    </>
  );

  if (!showHeading) {
    return (
      <section aria-labelledby={headingId} className="mt-6">
        <h2 id={headingId} className="sr-only">
          {workspace.name}
        </h2>
        {content}
      </section>
    );
  }

  return (
    <WorkspacePanel
      id={headingId}
      title={workspace.name}
      href={wsThemesLink}
      status={
        state.status === 'ready' &&
        state.refreshing && (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-primary">
            <Spinner className="size-3.5 text-primary" />
            <span className="hidden sm:inline">Actualizando…</span>
          </span>
        )
      }
      badge={
        state.status === 'ready'
          ? `${state.themes.length} ${state.themes.length === 1 ? 'tema' : 'temas'}`
          : undefined
      }
    >
      {content}
    </WorkspacePanel>
  );
}

export default function ThemesPage() {
  const { workspaces, loaded, byId } = useWorkspaces();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);
  const wsParam = searchParams.get('ws');
  const selected = byId(wsParam);

  const idsKey = workspaces.map((ws) => ws.id).join(',');
  const countsKey = `${idsKey}:${reloadKey}`;
  const [countsResult, setCountsResult] = useState<{
    key: string;
    counts: Map<string, number> | null;
  } | null>(null);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    fetchWorkspaceMeetingCounts(idsKey ? idsKey.split(',') : []).then(
      (counts) => {
        if (active) setCountsResult({ key: countsKey, counts });
      },
      () => {
        if (active) setCountsResult({ key: countsKey, counts: null });
      },
    );
    return () => {
      active = false;
    };
  }, [loaded, idsKey, countsKey]);

  if (wsParam && loaded && !selected) return <Navigate to="/temas" replace />;

  const countsReady = countsResult?.key === countsKey;
  const counts = countsReady ? countsResult.counts : undefined;
  const hasEnoughMeetings = (ws: Workspace) =>
    counts === null || (counts?.get(ws.id) ?? 0) >= MIN_MEETINGS;

  const shown = (selected ? [selected] : workspaces).filter(
    (ws) => countsReady && hasEnoughMeetings(ws),
  );

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-tight text-dark sm:text-[28px]">
              {selected ? `Temas · ${selected.name}` : 'Temas'}
            </h1>
            <p className="mt-0.5 text-sm text-primary">
              Temas que aparecen en al menos 2 reuniones
              {selected && ` · ${ROLE_LABEL[selected.role]}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Recargar temas"
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-accent/40"
          >
            <RefreshIcon size={22} />
          </button>
        </div>

        {workspaces.length > 1 && (
          <select
            aria-label="Espacio de trabajo"
            value={selected?.id ?? ''}
            onChange={(e) =>
              setSearchParams(e.target.value ? { ws: e.target.value } : {}, { replace: true })
            }
            className="mt-5 h-11 w-full rounded-[14px] border border-accent bg-background px-3 text-sm text-dark outline-hidden focus:border-2 focus:border-primary sm:w-72"
          >
            <option value="">Todos los espacios</option>
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        )}

        {(!loaded || (workspaces.length > 0 && !countsReady)) && (
          <div className="flex justify-center py-16">
            <Spinner className="text-primary" />
          </div>
        )}

        {loaded && workspaces.length === 0 && (
          <div className="mt-6 rounded-3xl bg-light p-8 text-center">
            <TagIcon size={28} className="mx-auto text-primary" />
            <p className="mt-2 font-semibold text-dark">Aún no tienes espacios de trabajo</p>
            <p className="mt-1 text-sm text-primary">
              Los temas se detectan a partir de las reuniones de cada espacio.
            </p>
          </div>
        )}

        {loaded && workspaces.length > 0 && countsReady && shown.length === 0 && (
          <div className="mt-6 rounded-3xl bg-light p-8 text-center">
            <TagIcon size={28} className="mx-auto text-primary" />
            <p className="mt-2 font-semibold text-dark">Aún no hay suficientes reuniones</p>
            <p className="mt-1 text-sm text-primary">
              {selected
                ? `Este espacio necesita al menos ${MIN_MEETINGS} reuniones para detectar temas recurrentes.`
                : `Ningún espacio tiene todavía al menos ${MIN_MEETINGS} reuniones para detectar temas recurrentes.`}
            </p>
          </div>
        )}

        {shown.map((ws) => (
          <WorkspaceThemes
            key={ws.id}
            workspace={ws}
            reloadKey={reloadKey}
            showHeading={!selected}
          />
        ))}
      </main>
    </div>
  );
}
