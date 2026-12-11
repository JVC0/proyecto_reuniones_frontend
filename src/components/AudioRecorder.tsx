import { useEffect, useRef, useState } from 'react';
import { formatClock } from '../lib/format';
import { MicIcon, StopIcon } from './Icons';

interface AudioRecorderProps {
  onRecorded: (file: File) => void;
  onRecordingChange: (recording: boolean) => void;
  onError: (message: string) => void;
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];

function extensionFor(type: string) {
  if (type.includes('mp4')) return 'm4a';
  if (type.includes('ogg')) return 'ogg';
  return 'webm';
}

export default function AudioRecorder({
  onRecorded,
  onRecordingChange,
  onError,
}: AudioRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        rec.onstop = null;
        rec.stop();
      }
      clearInterval(timerRef.current);
      releaseStream();
    };
  }, []);

  function releaseStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }

  async function start() {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The form may have been closed while the browser was asking for permission.
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t));
      // Plenty for speech, and keeps a two-hour meeting under the 50 MB upload limit.
      const rec = new MediaRecorder(stream, {
        ...(mimeType && { mimeType }),
        audioBitsPerSecond: 48_000,
      });
      const chunks: Blob[] = [];

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      rec.onstop = () => {
        const type = (rec.mimeType || 'audio/webm').split(';')[0];
        onRecorded(
          new File(chunks, `recording-${Date.now()}.${extensionFor(type)}`, {
            type,
          }),
        );
        releaseStream();
      };

      rec.start();
      recorderRef.current = rec;

      const startedAt = Date.now();
      setSeconds(0);
      timerRef.current = window.setInterval(
        () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
        250,
      );
      setRecording(true);
      onRecordingChange(true);
    } catch {
      releaseStream();
      onError('No se pudo acceder al micrófono. Revisa los permisos del navegador.');
    } finally {
      startingRef.current = false;
    }
  }

  function stop() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    clearInterval(timerRef.current);
    setRecording(false);
    onRecordingChange(false);
  }

  if (!supported) {
    return (
      <p className="rounded-lg border border-accent bg-background p-4 text-sm text-dark">
        Este navegador no puede grabar audio. Sube un archivo.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-primary/60 bg-background px-4 py-6">
      <button
        type="button"
        onClick={recording ? stop : start}
        aria-label={recording ? 'Detener la grabación' : 'Empezar a grabar'}
        className={`flex size-18 items-center justify-center rounded-full shadow-md transition active:scale-95 ${
          recording ? 'animate-pulse bg-red-700 text-white' : 'bg-primary text-on-primary'
        }`}
      >
        {recording ? <StopIcon size={30} /> : <MicIcon size={30} />}
      </button>
      <p className="text-sm text-dark" aria-live="polite">
        {recording ? (
          <>
            Grabando… <span className="font-semibold tabular-nums">{formatClock(seconds)}</span>
          </>
        ) : (
          'Pulsa para empezar a grabar'
        )}
      </p>
    </div>
  );
}
