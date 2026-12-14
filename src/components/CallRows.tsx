import { useState } from 'react';
import { Link } from 'react-router';
import Elapsed from './Elapsed';
import {
  callSummary,
  endOpenCall,
  joinPath,
  removeNotification,
  useOpenCalls,
  type OpenCall,
} from '../lib/openCalls';

export default function CallRows({
  calls,
  notify,
  removable = false,
}: {
  calls: OpenCall[];
  notify: (text: string) => void;
  /** En Notificaciones: permite eliminar el aviso. */
  removable?: boolean;
}) {
  const { refresh } = useOpenCalls();
  const [ending, setEnding] = useState<string | null>(null);

  async function end(call: OpenCall) {
    const verb = call.status === 'programada' ? 'Cancelar' : 'Terminar';
    if (!window.confirm(`¿${verb} “${call.title}” para todos?`)) return;
    setEnding(call.code);
    try {
      await endOpenCall(call);
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo terminar la llamada.');
    } finally {
      setEnding(null);
    }
  }

  async function remove(call: OpenCall) {
    try {
      await removeNotification(call);
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo eliminar la notificación.');
    }
  }

  return (
    <ul className="overflow-hidden rounded-xl border border-accent bg-surface">
      {calls.map((call) => (
        <li
          key={call.code}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-accent px-4 py-3 last:border-b-0"
        >
          <div className="min-w-0 flex-1 basis-52">
            <p className="flex items-center gap-2 font-semibold text-dark">
              {call.status === 'en_vivo' && (
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-red-600" />
              )}
              <span className="truncate">{call.title}</span>
            </p>
            <p className="text-sm text-primary">
              {callSummary(call)}
              {call.status === 'en_vivo' && call.started_at && (
                <>
                  {' · '}
                  <Elapsed since={Date.parse(call.started_at)} />
                </>
              )}
            </p>
          </div>
          {removable && (
            <button
              type="button"
              onClick={() => remove(call)}
              className="h-10 rounded-lg px-3 text-sm font-semibold text-primary"
            >
              Eliminar
            </button>
          )}
          {call.is_host && (
            <button
              type="button"
              onClick={() => end(call)}
              disabled={ending === call.code}
              className="h-10 rounded-lg border border-red-600 px-3 text-sm font-semibold text-red-700 disabled:opacity-60"
            >
              {call.status === 'programada' ? 'Cancelar' : 'Terminar'}
            </button>
          )}
          <Link
            to={joinPath(call)}
            className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
          >
            {call.is_host ? 'Entrar' : 'Unirse'}
          </Link>
        </li>
      ))}
    </ul>
  );
}
