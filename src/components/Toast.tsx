import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export function useToast(): [ReactNode, (text: string) => void] {
  const [message, setMessage] = useState<string | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    // Long messages, such as server errors, stay long enough to be read.
    timer.current = setTimeout(() => setMessage(null), Math.max(4000, text.length * 70));
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  const toast = message ? (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-lg bg-chrome px-4 py-3.5 text-sm text-on-chrome shadow-lg"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      {message}
    </div>
  ) : null;

  return [toast, show];
}
