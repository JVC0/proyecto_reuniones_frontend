import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchWorkspaces, type Workspace } from './workspaces';

export interface WorkspacesValue {
  workspaces: Workspace[];
  loaded: boolean;
  reload: () => void;
  /** Shows a just-created workspace without waiting for the reload. */
  add: (workspace: Workspace) => void;
  byId: (id: string | null | undefined) => Workspace | undefined;
}

export const WorkspacesContext = createContext<WorkspacesValue | null>(null);

export function useWorkspaces(): WorkspacesValue {
  const value = useContext(WorkspacesContext);
  if (!value) throw new Error('useWorkspaces must be used inside <WorkspacesContext>');
  return value;
}


export function useWorkspacesState(userId: string): WorkspacesValue {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchWorkspaces(userId).then(
      (list) => {
        if (!active) return;
        setWorkspaces(list);
        setLoaded(true);
      },
      (err: Error) => {
        console.error('Could not load the workspaces', err);
        if (active) setLoaded(true);
      },
    );
    return () => {
      active = false;
    };
  }, [userId, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const add = useCallback(
    (ws: Workspace) =>
      setWorkspaces((list) =>
        [...list.filter((w) => w.id !== ws.id), ws].sort((a, b) => a.name.localeCompare(b.name)),
      ),
    [],
  );
  const byId = useCallback(
    (id: string | null | undefined) => (id ? workspaces.find((w) => w.id === id) : undefined),
    [workspaces],
  );

  return { workspaces, loaded, reload, add, byId };
}
