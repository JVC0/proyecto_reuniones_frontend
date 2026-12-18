import { useEffect, useRef, useState } from 'react';
import { processMeeting } from '../shared/backend';
import { MEETINGS_TABLE, supabase } from '../shared/supabase';
import {
  fetchRecording,
  startRecording,
  stopRecording,
  waitForRecording,
  type RecordingStatus,
} from './recording';

const SYNC_MS = 5000;

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Algo ha fallado.');

const inProgress = (status: RecordingStatus) => status === 'starting' || status === 'active';

async function processRecording(meetingId: number, notify: (text: string) => void) {
  notify('Grabación guardada. Transcribiendo…');
  await processMeeting(meetingId);
  notify('La transcripción de la llamada está lista.');
}

async function hasAudio(meetingId: number) {
  const { data } = await supabase
    .from(MEETINGS_TABLE)
    .select('audio_path')
    .eq('id', meetingId)
    .maybeSingle();
  return !!(data as { audio_path: string | null } | null)?.audio_path;
}

interface RecordingOptions {
  meetingId: number;
  inCall: boolean;
  autoRecord: boolean;
  notify: (text: string) => void;
}

export function useRecording({ meetingId, inCall, autoRecord, notify }: RecordingOptions) {
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const statusRef = useRef<RecordingStatus>('idle');
  const stopping = useRef<Promise<void> | null>(null);
  // Mientras esta pestaña arranca o detiene, la consulta periódica no pisa el estado.
  const working = useRef(false);

  function update(next: RecordingStatus) {
    statusRef.current = next;
    setStatus(next);
  }

  async function sync() {
    try {
      const current = await fetchRecording(meetingId);
      update(current.status);
      return current;
    } catch {
      return null;
    }
  }

  // La hace quien pulsa "Detener": espera el MP3 y lanza la transcripción.
  async function finish() {
    working.current = true;
    update('ending');
    try {
      await waitForRecording(meetingId, 'complete');
      update('complete');
    } catch (err) {
      await sync();
      throw err;
    } finally {
      working.current = false;
    }
    void processRecording(meetingId, notify).catch((err) => notify(errorText(err)));
  }

  // Empieza con la primera persona que entra; si ya hubo grabación, no se repite.
  async function onConnected() {
    let current;
    try {
      current = await fetchRecording(meetingId);
    } catch (err) {
      if (autoRecord) notify(`No se pudo empezar a grabar: ${errorText(err)}`);
      return;
    }
    update(current.status);
    if (!autoRecord || (current.status !== 'idle' && current.status !== 'failed')) return;
    if (await hasAudio(meetingId)) return;
    working.current = true;
    update('starting');
    try {
      await startRecording(meetingId);
      await waitForRecording(meetingId, 'active');
      if (statusRef.current === 'starting') update('active');
    } catch (err) {
      // Se pidió detenerla mientras arrancaba, o ya la inició otra persona.
      if (statusRef.current !== 'starting') return;
      const latest = await sync();
      if (!latest || !inProgress(latest.status)) notify(errorText(err));
    } finally {
      if (!stopping.current) working.current = false;
    }
  }

  function stop(): Promise<void> {
    working.current = true;
    stopping.current ??= stopRecording(meetingId)
      .then(
        () => {
          // El MP3 tarda: se espera en segundo plano para no bloquear la llamada.
          void finish().catch((err) => notify(errorText(err)));
        },
        async (err) => {
          working.current = false;
          await sync();
          throw err;
        },
      )
      .finally(() => {
        stopping.current = null;
      });
    return stopping.current;
  }

  async function stopIfRecording() {
    if (stopping.current) return stopping.current;
    const current = await fetchRecording(meetingId);
    if (inProgress(current.status)) await stop();
  }

  // Refleja lo que hagan los demás participantes.
  useEffect(() => {
    if (!inCall) return;
    const timer = setInterval(() => {
      if (working.current) return;
      fetchRecording(meetingId).then(
        (current) => {
          if (working.current) return;
          if (current.status === 'failed' && inProgress(statusRef.current)) {
            notify(current.error || 'La grabación ha fallado.');
          }
          update(current.status);
        },
        () => {},
      );
    }, SYNC_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId, inCall]);

  return { status, onConnected, stop, stopIfRecording };
}
