import { useEffect, useEffectEvent, type RefObject } from 'react';

/**
 * Cierra un desplegable al pulsar fuera de él y, si se pide, con Escape.
 * Con 'capture', Escape se atiende antes que nadie y no sigue propagándose.
 */
export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onDismiss: () => void,
  escape?: 'bubble' | 'capture',
) {
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!open) return;
    const capture = escape === 'capture';
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) dismiss();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (capture) e.stopPropagation();
      dismiss();
    };
    document.addEventListener('pointerdown', onPointer);
    if (escape) document.addEventListener('keydown', onKey, capture);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey, capture);
    };
  }, [ref, open, escape]);
}
