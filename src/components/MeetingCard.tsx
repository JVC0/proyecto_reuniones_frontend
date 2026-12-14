import { Link } from 'react-router';
import type { CallSummary } from '../lib/calls';
import { FolderIcon, MicIcon, UsersIcon, VideoIcon } from './Icons';
import { canEdit, meetingTitle, type Meeting } from '../lib/meetings';
import { formatDate } from '../lib/format';
import { ROLE_LABEL } from '../lib/workspaces';

const MAX_CARD_TAGS = 3;

interface MeetingCardProps {
  meeting: Meeting;
  workspaceName?: string;
  className?: string;
}

export default function MeetingCard({
  meeting,
  workspaceName,
  className = 'flex',
}: MeetingCardProps) {
  const transcribed = !!meeting.texto_bruto?.trim();

  const date = new Date(meeting.created_at);

  const call = meeting.call;
  // Quien puede editar entra en la llamada; el resto ve la ficha.
  const joinable =
    !!call && (call.status === 'en_vivo' || call.status === 'programada') && canEdit(meeting);

  return (
    <article
      className={`${className} group relative items-start gap-4 border-b border-accent px-3 py-4 transition last:border-b-0 hover:bg-light/60 sm:px-5`}
    >
      <time dateTime={meeting.created_at} title={formatDate(meeting.created_at)} className="w-16 shrink-0 text-center">
        <span className="block font-display text-4xl font-bold leading-none text-dark">
          {date.getDate()}
        </span>
        <span className="mt-1 block text-sm text-primary">
          {date.toLocaleDateString('es', { month: 'short' })} {String(date.getFullYear()).slice(2)}
        </span>
      </time>

      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 wrap-break-word text-lg font-semibold leading-snug text-dark">
          {/* The link covers the whole row. */}
          <Link
            to={joinable ? `/llamadas/${meeting.id}` : `/reuniones/${meeting.id}`}
            state={{ meeting }}
            className="after:absolute after:inset-0 group-hover:underline"
          >
            {meetingTitle(meeting)}
          </Link>
        </h3>

        <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-primary">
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
            <li key={tag} className="max-w-32 truncate rounded bg-light px-1.5 text-xs font-semibold leading-5 text-dark">
              {tag}
            </li>
          ))}
          {meeting.tags.length > MAX_CARD_TAGS && (
            <li title={meeting.tags.slice(MAX_CARD_TAGS).join(', ')} className="text-xs font-semibold">
              +{meeting.tags.length - MAX_CARD_TAGS}
            </li>
          )}
        </ul>
      </div>

      <StatusBadge call={call} transcribed={transcribed} />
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

const PILL = 'shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold';

function StatusBadge({ call, transcribed }: { call?: CallSummary; transcribed: boolean }) {
  if (call?.status === 'en_vivo') {
    return (
      <span className={`${PILL} flex items-center gap-1.5 bg-red-100 text-red-800`}>
        <span className="size-2 rounded-full bg-red-600" />
        {call.recording ? 'En vivo · Grabando' : 'En vivo'}
      </span>
    );
  }
  if (transcribed) {
    return <span className="shrink-0 text-base font-semibold text-primary">Transcrita</span>;
  }
  if (call?.status === 'procesando') {
    return <span className={`${PILL} bg-amber-100 text-amber-900`}>Transcribiendo…</span>;
  }
  const label = call?.status === 'programada' ? 'Programada' : 'Pendiente';
  return (
    <span className="shrink-0 rounded border border-primary px-2.5 py-1 text-base font-semibold text-primary">
      {label}
    </span>
  );
}
