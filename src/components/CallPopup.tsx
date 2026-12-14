import { useState } from 'react';
import { Link } from 'react-router';
import { VideoIcon } from './Icons';
import { joinPath, useOpenCalls } from '../lib/openCalls';

const DISMISSED_KEY = 'dismissed-calls';

function readDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** Aviso de que hay una llamada a la que unirse. Una vez por llamada. */
export default function CallPopup() {
  const { calls } = useOpenCalls();
  const [dismissed, setDismissed] = useState(readDismissed);
  const call = calls.find(
    (c) => c.status === 'en_vivo' && !c.is_host && !c.dismissed && !dismissed.includes(c.code),
  );
  if (!call) return null;

  function dismiss(code: string) {
    const next = [...dismissed, code].slice(-50);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {}
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby="call-popup-title"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-sm rounded-xl border border-accent bg-surface p-4 shadow-xl sm:left-auto sm:right-4 sm:mx-0"
    >
      <div className="flex items-start gap-3">
        <span className="marker flex size-10 shrink-0 items-center justify-center rounded-xl">
          <VideoIcon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-primary">
            {call.invited ? `${call.host_name} te invitó a` : `${call.host_name} está en`}
          </p>
          <p id="call-popup-title" className="wrap-break-word font-semibold text-dark">
            {call.title}
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => dismiss(call.code)}
          className="h-10 rounded-lg px-3 text-sm font-semibold text-primary"
        >
          Ahora no
        </button>
        <Link
          to={joinPath(call)}
          onClick={() => dismiss(call.code)}
          className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          Unirse
        </Link>
      </div>
    </div>
  );
}
