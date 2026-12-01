import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FolderIcon, LockIcon, PlusIcon } from './Icons';
import { moreDisplay } from '../lib/preview';

interface WorkspacePanelProps {
  id: string;
  title: string;
  href: string;
  icon?: 'folder' | 'lock';
  badge?: ReactNode;
  status?: ReactNode;
  hideTitle?: boolean;
  children: ReactNode;
}

export function WorkspacePanel({
  id,
  title,
  href,
  icon = 'folder',
  badge,
  status,
  hideTitle = false,
  children,
}: WorkspacePanelProps) {
  const Icon = icon === 'lock' ? LockIcon : FolderIcon;
  return (
    <section
      aria-labelledby={id}
      className="mt-6 rounded-[28px] border border-accent bg-surface p-4 shadow-sm first:mt-0 sm:p-5"
    >
      <div className="mb-4 flex items-center gap-2 border-b border-accent/60 pb-3">
        {hideTitle ? (
          <h2 id={id} className="sr-only">
            {title}
          </h2>
        ) : (
          <>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent">
              <Icon size={18} />
            </span>
            <h2 id={id} className="min-w-0 flex-1 truncate text-lg font-bold text-dark">
              <Link to={href} className="hover:underline">
                {title}
              </Link>
            </h2>
          </>
        )}
        {status}
        {badge !== undefined && (
          <span className="shrink-0 rounded-full bg-light px-2.5 py-1 text-xs font-semibold text-dark">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

export function PanelMoreLink({
  href,
  count,
  children,
}: {
  href: string;
  count: number;
  children: ReactNode;
}) {
  const display = moreDisplay(count);
  if (!display) return null;
  return (
    <Link
      to={href}
      className={`${display} mt-4 h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-accent px-3 text-sm font-semibold text-primary transition hover:border-primary hover:bg-light`}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
        <PlusIcon size={18} />
      </span>
      <span className="truncate">{children}</span>
    </Link>
  );
}
