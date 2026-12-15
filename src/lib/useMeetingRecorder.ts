// La sala de LiveKit cambia por dentro sin cambiar de referencia.
'use no memo';
import { useEffect, useRef, useState } from 'react';
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';
import { canRecordMeeting, MeetingRecorder, type RecordingResult } from './meetingRecorder';
import { readRecordingNotice, RECORDING_TOPIC } from './recordingNotice';

// El aviso se repite cada 5 s: tras tres sin llegar, se da por terminada.
const NOTICE_EXPIRES_MS = 16_000;

export type LocalRecordingState = 'idle' | 'starting' | 'recording' | 'saving';

/** Para el botón "Grabar / Detener". Al salir de la sala, se detiene y se guarda. */
export function useMeetingRecorder(room: Room, title: string, notify: (text: string) => void) {
  const [state, setState] = useState<LocalRecordingState>('idle');
  const recorderRef = useRef<MeetingRecorder | null>(null);

  useEffect(() => () => void recorderRef.current?.stop(), []);

  function finished({ fileName, how, error }: RecordingResult) {
    recorderRef.current = null;
    setState('idle');
    const where = how === 'saved' ? `Grabación guardada: ${fileName}` : `Descargando ${fileName}`;
    notify(error ? `${error} ${where}` : where);
  }

  async function start() {
    if (recorderRef.current) return;
    const recorder = new MeetingRecorder(room, title, finished);
    recorderRef.current = recorder;
    setState('starting');
    try {
      if (await recorder.start()) {
        // Si ya se cortó, finished() se encarga del estado.
        if (recorderRef.current === recorder) setState('recording');
        return;
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo empezar a grabar.');
    }
    recorderRef.current = null;
    setState('idle');
  }

  function stop() {
    if (!recorderRef.current) return;
    setState('saving');
    void recorderRef.current.stop();
  }

  return { state, start, stop, supported: canRecordMeeting() };
}

/** Nombres de quienes, además de ti, están grabando en su equipo. */
export function useRecordingNotices(room: Room): string[] {
  const [recorders, setRecorders] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    const lastSeen = new Map<string, number>();
    const set = (identity: string, name: string | null) => {
      if (name === null) lastSeen.delete(identity);
      else lastSeen.set(identity, Date.now());
      setRecorders((current) => {
        if (name === null ? !current.has(identity) : current.get(identity) === name) return current;
        const next = new Map(current);
        if (name === null) next.delete(identity);
        else next.set(identity, name);
        return next;
      });
    };
    // Por si el mensaje de "he terminado" se pierde o tarda.
    const expiry = setInterval(() => {
      for (const [identity, seen] of lastSeen) {
        if (Date.now() - seen > NOTICE_EXPIRES_MS) set(identity, null);
      }
    }, 1000);
    const onData = (
      payload: Uint8Array,
      from?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      if (topic !== RECORDING_TOPIC || !from) return;
      const recording = readRecordingNotice(payload);
      if (recording !== null) set(from.identity, recording ? from.name || from.identity : null);
    };
    const onLeft = (p: RemoteParticipant) => set(p.identity, null);
    const onDisconnected = () => {
      lastSeen.clear();
      setRecorders(new Map());
    };

    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.ParticipantDisconnected, onLeft);
    room.on(RoomEvent.Disconnected, onDisconnected);
    return () => {
      clearInterval(expiry);
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.ParticipantDisconnected, onLeft);
      room.off(RoomEvent.Disconnected, onDisconnected);
    };
  }, [room]);

  return [...recorders.values()];
}
