import { Link } from 'react-router';
import { ClockIcon, FolderIcon } from './Icons';
import { meetingTitle, type Meeting } from '../lib/meetings';
import { formatDate } from '../lib/format';

interface MeetingCardProps {
  meeting: Meeting;
  /** Shown when the meeting is shared in a workspace. */
  workspaceName?: string;
}

export default function MeetingCard({ meeting, workspaceName }: MeetingCardProps) {
  return (
    <article className="flex flex-col rounded-3xl bg-light p-5 shadow-[0_8px_20px_rgba(79,65,16,0.12)]">
      <h3 className="line-clamp-2 wrap-break-word text-lg font-bold text-dark">
        {meetingTitle(meeting)}
      </h3>
      <p className="mt-1.5 flex items-center gap-1.5 text-sm text-primary">
        <ClockIcon size={16} />
        <time dateTime={meeting.created_at}>{formatDate(meeting.created_at)}</time>
      </p>

      {workspaceName && (
        <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
          <FolderIcon size={14} />
          <span className="truncate">{workspaceName}</span>
        </p>
      )}

      {meeting.role !== 'owner' && (
        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-primary">
          Shared with you · {meeting.role}
        </p>
      )}

      {!meeting.texto_bruto && (
        <p className="mt-1 text-xs italic text-primary">Transcription pending…</p>
      )}
      <Link
        to={`/reuniones/${meeting.id}`}
        state={{ meeting }}
        className="mt-4 flex h-11 items-center justify-center rounded-[14px] border-[1.5px] border-primary bg-background text-sm font-semibold text-dark transition active:scale-[0.99]"
      >
        View more details
      </Link>
    </article>
  );
}
