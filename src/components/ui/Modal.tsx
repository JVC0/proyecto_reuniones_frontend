import { useEffect, useState, type ReactNode } from 'react';
import { CloseIcon } from './Icons';
import { ModalFooterContext } from '../../lib/shared/modalFooter';

interface ModalProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
}

const WIDTHS = {
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl lg:max-w-4xl',
};

export default function Modal({ title, onClose, children, size = 'md' }: ModalProps) {
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 motion-safe:animate-fade-in sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90dvh] w-full flex-col ${WIDTHS[size]} sm:max-h-[calc(100dvh-2rem)] rounded-t-xl bg-surface shadow-2xl motion-safe:animate-sheet-in sm:rounded-xl sm:motion-safe:animate-pop-in`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center gap-2 border-b border-accent py-2 pl-5 pr-2">
          <h2 id="modal-title" className="min-w-0 flex-1 wrap-break-word text-lg font-bold text-dark">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary active:bg-accent/40"
          >
            <CloseIcon size={22} />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-5 py-5">
          <ModalFooterContext value={footer}>{children}</ModalFooterContext>
        </div>
        <div ref={setFooter} className="shrink-0 border-t border-accent px-5 py-3 empty:hidden" />
      </div>
    </div>
  );
}
