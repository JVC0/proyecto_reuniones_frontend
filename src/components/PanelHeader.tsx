import type { ReactNode } from 'react';

interface PanelHeaderProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  action?: ReactNode;
}

export default function PanelHeader({ icon, title, subtitle, action }: PanelHeaderProps) {
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-b border-accent px-5 py-3">
      <span className="shrink-0 text-primary">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] font-semibold text-dark">{title}</h2>
        <p className="truncate text-xs text-primary">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}
