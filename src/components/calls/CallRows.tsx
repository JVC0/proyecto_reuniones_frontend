import { useState } from 'react';
import { Link } from 'react-router';
import EditCallDialog from './EditCallDialog';
import CallStatusText from './CallStatusText';
import {
  endOpenCall,
  joinPath,
  removeNotification,
  useOpenCalls,
  type OpenCall,
} from '../../lib/calls/openCalls';

export default function CallRows({
  calls,
  notify,
  removable = false,
}: {
  calls: OpenCall[];
  notify: (text: string) => void;
  removable?: boolean;
}) {
  const { refresh } = useOpenCalls();
  const [ending, setEnding] = useState<string | null>(null);
  const [editing, setEditing] = useState<OpenCall | null>(null);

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
    <>
      <ul className="overflow-hidden rounded-xl border border-accent bg-surface">
        {calls.map((call) => (
          <li
            key={call.code}
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-accent px-4 py-4 last:border-b-0 ${
              call.status === 'en_vivo' ? 'bg-live-bg' : ''
            }`}
          >
            <div className="min-w-0 flex-1 basis-52">
              <p className="flex items-center gap-2 font-semibold text-dark">
                {call.status === 'en_vivo' && (
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-live" />
                )}
                <span className="truncate">{call.title}</span>
              </p>
              <p className="text-sm text-muted">
                <CallStatusText call={call} />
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
            {call.is_host && call.status === 'programada' && (
              <button
                type="button"
                onClick={() => setEditing(call)}
                className="h-10 rounded-lg border border-accent px-3 text-sm font-semibold text-dark hover:bg-light"
              >
                Editar
              </button>
            )}
            {call.is_host && (
              <button
                type="button"
                onClick={() => end(call)}
                disabled={ending === call.code}
                className="h-10 rounded-lg border border-live px-3 text-sm font-semibold text-live disabled:opacity-60"
              >
                {call.status === 'programada' ? 'Cancelar' : 'Terminar'}
              </button>
            )}
            <Link
              to={joinPath(call)}
              className={`flex h-10 items-center rounded-lg px-5 text-sm font-semibold ${
                call.status === 'en_vivo' ? 'bg-live text-on-live' : 'bg-primary text-on-primary'
              }`}
            >
              {call.is_host ? 'Entrar' : 'Unirse'}
            </Link>
          </li>
        ))}
      </ul>
      {editing && (
        <EditCallDialog
          call={{
            meetingId: editing.meeting_id,
            code: editing.code,
            title: editing.title,
            scheduledAt: editing.scheduled_at,
          }}
          onClose={() => setEditing(null)}
          onSaved={refresh}
          notify={notify}
        />
      )}
    </>
  );
}
