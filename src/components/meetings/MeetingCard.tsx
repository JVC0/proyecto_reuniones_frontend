import { useState } from 'react';
import { Link } from 'react-router';
import { deleteScheduledCall, type CallSummary } from '../../lib/calls/calls';
import { formatDate } from '../../lib/shared/format';
import { agendaDate, canEdit, meetingTitle, type Meeting } from '../../lib/meetings/meetings';
import { ROLE_LABEL } from '../../lib/workspaces/workspaces';
import EditCallDialog from '../calls/EditCallDialog';
import { FolderIcon, MicIcon, UsersIcon, VideoIcon } from '../ui/Icons';

const MAX_CARD_TAGS = 3;

interface MeetingCardProps {
  meeting: Meeting;
  workspaceName?: string;
  onChanged?: () => void;
  className?: string;
}

export default function MeetingCard({
  meeting,
  workspaceName,
  onChanged,
  className = 'flex',
}: MeetingCardProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const transcribed = !!meeting.texto_bruto?.trim();

  const date = new Date(agendaDate(meeting));

  const call = meeting.call;
  const joinable =
    !!call && (call.status === 'en_vivo' || call.status === 'programada') && canEdit(meeting);

  const deletable = call?.status === 'programada' && meeting.role === 'owner';

  async function remove() {
    if (!window.confirm(`¿Eliminar la llamada programada “${meetingTitle(meeting)}”?`)) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteScheduledCall(meeting.id);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la llamada.');
      setDeleting(false);
    }
  }

  return (
    <article className={`${className} gap-3 sm:gap-4`}>
      <time
        dateTime={agendaDate(meeting)}
        title={formatDate(agendaDate(meeting))}
        className="w-12 shrink-0 pt-4 text-right text-[15px] font-semibold tabular-nums text-dark"
      >
        {date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
      </time>
      <span aria-hidden="true" className="w-0.5 shrink-0 bg-accent" />

      <div className="group relative mb-2.5 flex min-w-0 flex-1 flex-wrap items-center gap-3 rounded-xl border border-accent bg-surface px-4 py-4 transition hover:border-primary">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="line-clamp-2 wrap-break-word text-lg font-semibold leading-snug text-dark">
            <Link
              to={joinable ? `/llamadas/${meeting.id}` : `/reuniones/${meeting.id}`}
              state={{ meeting }}
              className="after:absolute after:inset-0 after:rounded-xl group-hover:underline"
            >
              {meetingTitle(meeting)}
            </Link>
          </h3>

          <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <li className="flex items-center gap-1.5">
              {call || meeting.video_path ? <VideoIcon size={15} /> : <MicIcon size={15} />}
              {call ? callSummary(call) : meeting.video_path ? 'Vídeo' : 'Audio'}
            </li>
            {workspaceName && (
              <li className="flex min-w-0 items-center gap-1.5">
                <FolderIcon size={15} className="shrink-0" />
                <span className="truncate">{workspaceName}</span>
              </li>
            )}
            {meeting.role !== 'owner' && (
              <li className="flex items-center gap-1.5">
                <UsersIcon size={15} />
                Compartida contigo, {ROLE_LABEL[meeting.role].toLowerCase()}
              </li>
            )}
            {meeting.tags.slice(0, MAX_CARD_TAGS).map((tag) => (
              <li
                key={tag}
                className="max-w-32 truncate rounded bg-light px-1.5 text-xs font-semibold leading-5 text-dark"
              >
                {tag}
              </li>
            ))}
            {meeting.tags.length > MAX_CARD_TAGS && (
              <li
                title={meeting.tags.slice(MAX_CARD_TAGS).join(', ')}
                className="text-xs font-semibold"
              >
                +{meeting.tags.length - MAX_CARD_TAGS}
              </li>
            )}
          </ul>
        </div>

        <StatusBadge call={call} transcribed={transcribed} />
        {deletable && (
          /* En móvil los dos botones comparten una fila a partes iguales. */
          <div className="flex basis-full gap-2 sm:basis-auto">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="relative z-10 h-11 flex-1 rounded-lg border border-accent px-3 text-sm font-semibold text-dark hover:bg-light sm:h-10 sm:flex-none"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className="relative z-10 h-11 flex-1 rounded-lg border border-live px-3 text-sm font-semibold text-live disabled:opacity-60 sm:h-10 sm:flex-none"
            >
              Cancelar
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="basis-full text-sm text-red-700">
            {error}
          </p>
        )}
        {editing && call && (
          <EditCallDialog
            call={{
              meetingId: meeting.id,
              code: '',
              title: meetingTitle(meeting),
              scheduledAt: call.scheduled_at,
            }}
            onClose={() => setEditing(false)}
            onSaved={() => onChanged?.()}
          />
        )}
      </div>
    </article>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function callSummary(call: CallSummary) {
  return [
    'Llamada',
    call.participants > 0 && plural(call.participants, 'persona', 'personas'),
    call.externals > 0 && plural(call.externals, 'externo', 'externos'),
    call.duration_seconds && `${Math.max(1, Math.round(call.duration_seconds / 60))} min`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const PILL = 'shrink-0 rounded-full px-3 py-1 text-sm font-semibold';

function StatusBadge({ call, transcribed }: { call?: CallSummary; transcribed: boolean }) {
  if (call?.status === 'en_vivo') {
    return (
      <span className={`${PILL} flex items-center gap-1.5 bg-live-bg text-live`}>
        <span className="size-2 rounded-full bg-live" />
        {call.recording ? 'En vivo · Grabando' : 'En vivo'}
      </span>
    );
  }
  if (transcribed) {
    return <span className="shrink-0 text-sm font-semibold text-primary">Transcrita</span>;
  }
  if (call?.status === 'procesando') {
    return <span className={`${PILL} bg-warn-bg text-warn`}>Transcribiendo…</span>;
  }
  const label = call?.status === 'programada' ? 'Programada' : 'Pendiente';
  return <span className={`${PILL} bg-light text-dark`}>{label}</span>;
}
