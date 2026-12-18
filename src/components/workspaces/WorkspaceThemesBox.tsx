import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRightIcon, TagIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import { fetchStoredThemes, type RecurringTheme } from '../../lib/shared/backend';
import type { Workspace } from '../../lib/workspaces/workspaces';

const SHOWN = 8;

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; themes: RecurringTheme[] };

export default function WorkspaceThemesBox({ workspace }: { workspace: Workspace }) {
  const [result, setResult] = useState<{ key: string; state: State } | null>(null);
  const state: State = result?.key === workspace.id ? result.state : { status: 'loading' };
  const link = `/temas?ws=${workspace.id}`;
  // En móvil va plegado para no empujar las reuniones; en escritorio se ve siempre.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const show = (next: State) => active && setResult({ key: workspace.id, state: next });
    fetchStoredThemes(workspace.id).then(
      (themes) => show({ status: 'ready', themes }),
      () => show({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [workspace.id]);

  const themes = state.status === 'ready' ? state.themes : [];

  return (
    <aside
      aria-label={`Temas de ${workspace.name}`}
      className="min-w-0 rounded-xl border border-accent bg-surface p-4 lg:sticky lg:top-4 lg:w-96 lg:shrink-0"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 text-left lg:pointer-events-none lg:mb-3"
        >
          <span className="shrink-0 text-primary">
            <TagIcon size={18} />
          </span>
          <span className="min-w-0 flex-1 truncate text-lg font-bold text-dark">Temas</span>
          {state.status === 'ready' && themes.length > 0 && (
            <span className="shrink-0 rounded-full bg-light px-2.5 py-1 text-xs font-semibold text-dark">
              {themes.length}
            </span>
          )}
          <ChevronRightIcon
            size={18}
            className={`shrink-0 text-primary transition lg:hidden ${open ? '-rotate-90' : 'rotate-90'}`}
          />
        </button>
      </h2>

      <div className={`${open ? 'mt-3' : 'hidden'} lg:mt-0 lg:block`}>
        {state.status === 'loading' && (
          <div className="flex justify-center py-6">
            <Spinner className="text-primary" />
          </div>
        )}
        {state.status === 'error' && (
          <p className="text-sm text-red-700">No se pudieron cargar los temas.</p>
        )}
        {state.status === 'ready' && themes.length === 0 && (
          <p className="rounded-lg bg-light p-3 text-sm text-muted">
            Aquí aparecerán los temas que se repitan en al menos 2 reuniones de este workspace.
          </p>
        )}

        {themes.length > 0 && (
          <>
            <ul className="flex flex-col gap-1">
              {themes.slice(0, SHOWN).map((theme) => (
                <li key={theme.id}>
                  <Link
                    to={link}
                    title={theme.description ?? undefined}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-dark transition hover:bg-light"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{theme.name}</span>
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-on-primary">
                      {theme.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to={link}
              className="mt-3 flex h-10 items-center justify-center gap-1 rounded-lg border border-accent text-sm font-semibold text-primary transition hover:border-primary hover:bg-light"
            >
              {themes.length > SHOWN ? `Ver los ${themes.length} temas` : 'Ver detalles'}
              <ChevronRightIcon size={16} />
            </Link>
          </>
        )}
      </div>
    </aside>
  );
}
