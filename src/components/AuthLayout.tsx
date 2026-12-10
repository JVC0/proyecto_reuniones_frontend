import type { CSSProperties, ReactNode } from 'react';
import type { IconComponent } from './Icons';

interface AuthLayoutProps {
  icon: IconComponent;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  header?: ReactNode;
}

export default function AuthLayout({
  icon: Icon,
  title,
  subtitle,
  children,
  footer,
  header,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh bg-surface">
      <TranscriptSample />
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        <main className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-100">
            <div className="marker flex size-12 items-center justify-center rounded-lg">
              <Icon size={26} />
            </div>
            <h1 className="mt-5 text-3xl font-bold text-dark">{title}</h1>
            <p className="mt-1.5 text-[15px] text-primary">{subtitle}</p>
            <div className="mt-7">{children}</div>
            <div className="mt-6 flex items-center justify-center text-dark">{footer}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

const SAMPLE = [
  { speaker: 'Marta', color: 0, clock: '0:04', text: '¿Quién se encarga de enviar el presupuesto?' },
  { speaker: 'Diego', color: 3, clock: '0:09', text: 'Yo. Lo tenéis el viernes por la mañana.', now: true },
  { speaker: 'Lucía', color: 2, clock: '0:15', text: 'Perfecto, entonces cerramos la fecha el lunes.' },
];

/** An example of what a recorded meeting turns into. Decorative. */
function TranscriptSample() {
  return (
    <aside aria-hidden className="hidden w-[46%] max-w-170 flex-col justify-center gap-10 bg-background px-12 lg:flex xl:px-16">
      <p className="max-w-md font-display text-4xl font-bold leading-tight text-dark">
        Graba la reunión. Lee quién dijo qué.
      </p>
      <ol className="transcript flex max-w-md flex-col gap-4">
        {SAMPLE.map((line) => (
          <li key={line.clock} style={{ '--spk': `var(--spk-${line.color})` } as CSSProperties}>
            <p className="mb-1 flex gap-2 text-sm">
              <strong className="text-(--spk)">{line.speaker}</strong>
              <span className="tabular-nums text-(--t-muted)">{line.clock}</span>
            </p>
            <p className="transcript-bubble" data-active={line.now || undefined}>
              {line.text}
            </p>
          </li>
        ))}
      </ol>
    </aside>
  );
}
