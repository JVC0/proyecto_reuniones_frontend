import { Link } from 'react-router';
import { FolderIcon, MicIcon, UsersIcon, VideoIcon } from './Icons';
import { meetingTitle, type Meeting } from '../lib/meetings';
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
            to={`/reuniones/${meeting.id}`}
            state={{ meeting }}
            className="after:absolute after:inset-0 group-hover:underline"
          >
            {meetingTitle(meeting)}
          </Link>
        </h3>

        <ul className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-primary">
          <li className="flex items-center gap-1.5">
            {meeting.video_path ? <VideoIcon size={15} /> : <MicIcon size={15} />}
            {meeting.video_path ? 'Vídeo' : 'Audio'}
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

      {transcribed ? (
        <span className="shrink-0 text-base font-semibold text-primary">Transcrita</span>
      ) : (
        <span className="shrink-0 rounded border border-primary px-2.5 py-1 text-base font-semibold text-primary">Pendiente</span>
      )}
    </article>
  );
}
