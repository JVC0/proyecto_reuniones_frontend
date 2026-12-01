import { Link } from 'react-router';
import { ChevronRightIcon, ClockIcon, FolderIcon, UsersIcon } from './Icons';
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

  return (
    <article
      className={`${className} flex-col rounded-3xl bg-light p-5 shadow-[0_8px_20px_rgba(79,65,16,0.12)]`}
    >
      <div className="flex items-start gap-3">
        <h3 className="line-clamp-2 min-w-0 flex-1 wrap-break-word text-lg font-bold text-dark">
          <Link to={`/reuniones/${meeting.id}`} state={{ meeting }} className="hover:underline">
            {meetingTitle(meeting)}
          </Link>
        </h3>
        {transcribed ? (
          <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary">
            Transcrita
          </span>
        ) : (
          <span className="shrink-0 rounded-full border border-primary bg-background px-2.5 py-1 text-xs font-semibold text-primary">
            Pendiente
          </span>
        )}
      </div>

      <ul className="mt-3 flex flex-col gap-1.5 border-t border-accent/60 px-2 pt-3 text-sm text-dark">
        <li className="flex items-center gap-2">
          <ClockIcon size={16} className="shrink-0 text-primary" />
          <time dateTime={meeting.created_at}>{formatDate(meeting.created_at)}</time>
        </li>
        {workspaceName && (
          <li className="flex items-center gap-2">
            <FolderIcon size={16} className="shrink-0 text-primary" />
            <span className="truncate font-medium">{workspaceName}</span>
          </li>
        )}
        {meeting.role !== 'owner' && (
          <li className="flex items-center gap-2 text-primary">
            <UsersIcon size={16} className="shrink-0" />
            <span className="truncate">Compartida contigo · {ROLE_LABEL[meeting.role]}</span>
          </li>
        )}
      </ul>

      {meeting.tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1 px-2" aria-label="Etiquetas">
          {meeting.tags.slice(0, MAX_CARD_TAGS).map((tag) => (
            <li
              key={tag}
              className="max-w-32 truncate rounded-full border border-accent bg-background px-2 py-0.5 text-xs font-semibold text-dark"
            >
              {tag}
            </li>
          ))}
          {meeting.tags.length > MAX_CARD_TAGS && (
            <li
              title={meeting.tags.slice(MAX_CARD_TAGS).join(', ')}
              className="rounded-full bg-accent/60 px-2 py-0.5 text-xs font-semibold text-dark"
            >
              +{meeting.tags.length - MAX_CARD_TAGS}
            </li>
          )}
        </ul>
      )}

      <Link
        to={`/reuniones/${meeting.id}`}
        state={{ meeting }}
        className="mt-auto flex h-9 items-center gap-1 self-start rounded-lg px-2 pt-2 text-sm font-semibold text-primary transition hover:bg-accent/30"
      >
        Más detalles
        <ChevronRightIcon size={16} />
      </Link>
    </article>
  );
}
