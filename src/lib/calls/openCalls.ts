import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { endCall, endTestCall, fetchTestCalls, TEST_SERVER } from './calls';
import { supabase } from '../shared/supabase';
import type { Workspace } from '../workspaces/workspaces';

export interface OpenCall {
  meeting_id: number;
  code: string;
  title: string;
  host_name: string;
  status: 'en_vivo' | 'programada';
  scheduled_at: string | null;
  participants: number;
  is_host: boolean;
  invited: boolean;
  dismissed: boolean;
  started_at: string | null;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });

export function callSummary(call: OpenCall): string {
  const host = call.is_host ? 'Tú organizas' : `Organiza ${call.host_name}`;
  const state =
    call.status === 'programada'
      ? call.scheduled_at
        ? `Programada para el ${when(call.scheduled_at)}`
        : 'Programada'
      : 'En vivo';
  return `${state} · ${host}${call.invited && !call.is_host ? ' · Te han invitado' : ''}`;
}

export const joinPath = (call: OpenCall) =>
  TEST_SERVER ? `/l/${call.code}` : `/llamadas/${call.meeting_id}`;

export const endOpenCall = (call: OpenCall): Promise<unknown> =>
  TEST_SERVER ? endTestCall(call.code) : endCall(call.meeting_id);

const dismissedKey = (email: string) => `removed-notifications:${email}`;

function readRemoved(email: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(dismissedKey(email)) ?? '[]') as string[];
  } catch {
    return [];
  }
}

const sessionEmail = async () =>
  (await supabase.auth.getSession()).data.session?.user.email?.toLowerCase() ?? '';

export async function removeNotification(call: OpenCall): Promise<void> {
  if (!TEST_SERVER) {
    const { error } = await supabase
      .from('call_dismissals')
      .upsert({ doc_id: call.meeting_id }, { ignoreDuplicates: true });
    if (error) throw new Error('No se pudo eliminar la notificación.');
    return;
  }
  const email = await sessionEmail();
  const next = [...readRemoved(email), call.code].slice(-100);
  localStorage.setItem(dismissedKey(email), JSON.stringify(next));
}

async function fetchOpenCalls(workspaces: Workspace[]): Promise<OpenCall[]> {
  if (!TEST_SERVER) {
    const { data, error } = await supabase.rpc('my_open_calls');
    if (error) throw error;
    return (data ?? []) as OpenCall[];
  }

  const [calls, email] = await Promise.all([fetchTestCalls(), sessionEmail()]);
  const removed = readRemoved(email);
  const mine = new Set(workspaces.map((w) => w.id));
  return calls.flatMap((call, i) => {
    const isHost = call.host_email === email;
    const invited = call.invitees.includes(email);
    const member = !!call.workspace_id && mine.has(call.workspace_id);
    if (call.status === 'terminada' || !(isHost || invited || member)) return [];
    return [
      {
        meeting_id: -(i + 1),
        code: call.code,
        title: call.title,
        host_name: call.host_name,
        status: call.status,
        scheduled_at: call.scheduled_at,
        participants: 0,
        is_host: isHost,
        invited,
        dismissed: removed.includes(call.code),
        started_at: call.started_at ? new Date(call.started_at).toISOString() : null,
      },
    ];
  });
}

export const NOTIFICATIONS_PAGE_SIZE = 5;

interface Notifications {
  notifications: OpenCall[];
  total: number;
}

async function fetchNotifications(workspaces: Workspace[], limit: number): Promise<Notifications> {
  if (TEST_SERVER) {
    const all = (await fetchOpenCalls(workspaces)).filter((c) => !c.is_host && !c.dismissed);
    return { notifications: all.slice(0, limit), total: all.length };
  }
  const { data, error } = await supabase.rpc('my_call_notifications', { p_limit: limit });
  if (error) throw error;
  const rows = (data ?? []) as (OpenCall & { total: number })[];
  return { notifications: rows, total: rows[0]?.total ?? 0 };
}

const POLL_MS = 5000;

export interface OpenCallsValue {
  calls: OpenCall[];
  notifications: OpenCall[];
  notificationsTotal: number;
  loadMoreNotifications: () => void;
  refresh: () => void;
}

export function useOpenCallsState(workspaces: Workspace[]): OpenCallsValue {
  const [calls, setCalls] = useState<OpenCall[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(NOTIFICATIONS_PAGE_SIZE);
  const [page, setPage] = useState<Notifications>({ notifications: [], total: 0 });

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      Promise.allSettled([
        fetchOpenCalls(workspaces).then((next) => {
          if (active) setCalls(next);
        }),
        fetchNotifications(workspaces, limit).then((next) => {
          if (active) setPage(next);
        }),
      ]).then(() => {
        if (active) timer = setTimeout(poll, POLL_MS);
      });
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspaces, attempt, limit]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const loadMoreNotifications = useCallback(
    () => setLimit((n) => n + NOTIFICATIONS_PAGE_SIZE),
    [],
  );
  return {
    calls,
    notifications: page.notifications,
    notificationsTotal: page.total,
    loadMoreNotifications,
    refresh,
  };
}

export const OpenCallsContext = createContext<OpenCallsValue>({
  calls: [],
  notifications: [],
  notificationsTotal: 0,
  loadMoreNotifications: () => {},
  refresh: () => {},
});

export const useOpenCalls = () => useContext(OpenCallsContext);
