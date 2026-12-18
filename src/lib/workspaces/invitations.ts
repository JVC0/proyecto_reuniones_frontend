import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchMyInvitations, type WorkspaceInvitation } from './workspaces';

const POLL_MS = 15_000;

export interface InvitationsValue {
  invitations: WorkspaceInvitation[];
  refresh: () => void;
}

export function useInvitationsState(): InvitationsValue {
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      fetchMyInvitations()
        .then(
          (next) => {
            if (active) setInvitations(next);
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
  }, [attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return { invitations, refresh };
}

export const InvitationsContext = createContext<InvitationsValue>({
  invitations: [],
  refresh: () => {},
});

export const useInvitations = () => useContext(InvitationsContext);
