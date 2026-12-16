import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import Field from './Field';
import SubmitButton from './SubmitButton';
import AudioRecorder from './AudioRecorder';
import MediaPlayer from './MediaPlayer';
import SegmentedControl from './SegmentedControl';
import WorkspacePicker from './WorkspacePicker';
import { TextIcon, UploadIcon, VideoIcon } from './Icons';
import {
  createMeeting,
  MAX_AUDIO_BYTES,
  MAX_VIDEO_BYTES,
  VIDEO_TYPES,
} from '../lib/meetings';
import { extractAudio } from '../lib/videoToAudio';
import { processMeeting } from '../lib/backend';
import { canWriteTo } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface NewMeetingFormProps {
  userId: string;
  notify: (text: string) => void;
  onSubmitted: () => void;
  /** The transcription asked for here has finished. */
  onProcessed: () => void;
  /** True while there is a recording that closing the form would lose. */
  onUnsavedRecording: (unsaved: boolean) => void;
  defaultWorkspaceId?: string | null;
}

type Mode = 'upload' | 'video' | 'record';

interface Selection {
  /** The audio that gets transcribed. */
  file: File;
  /** Set when the audio was taken from a video. */
  video?: File;
  /** Preview of what was picked: the video if there is one. */
  url: string;
}

export default function NewMeetingForm({
  userId,
  notify,
  onSubmitted,
  onProcessed,
  onUnsavedRecording,
  defaultWorkspaceId = null,
}: NewMeetingFormProps) {
  const writable = useWorkspaces().workspaces.filter(canWriteTo);
  const [workspaceId, setWorkspaceId] = useState<string>(() =>
    defaultWorkspaceId && writable.some((w) => w.id === defaultWorkspaceId)
      ? defaultWorkspaceId
      : writable.length === 1
        ? writable[0].id
        : '',
  );
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<Mode>('upload');
  const [audio, setAudio] = useState<Selection | null>(null);
  const [extracting, setExtracting] = useState<{ name: string; progress: number } | null>(null);
  const extractionRef = useRef<AbortController | null>(null);
  const [recording, setRecording] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; audio?: string; workspace?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const audioRef = useRef<Selection | null>(null);

  useEffect(() => {
    return () => {
      extractionRef.current?.abort();
      if (audioRef.current) URL.revokeObjectURL(audioRef.current.url);
    };
  }, []);

  function replaceAudio(file: File | null, video?: File) {
    extractionRef.current?.abort();
    setExtracting(null);
    if (audioRef.current) URL.revokeObjectURL(audioRef.current.url);
    const next = file ? { file, video, url: URL.createObjectURL(video ?? file) } : null;
    audioRef.current = next;
    setAudio(next);
    onUnsavedRecording(false);
    if (file) setErrors((e) => ({ ...e, audio: undefined }));
  }

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.type && !file.type.startsWith('audio/')) {
      setErrors((e) => ({ ...e, audio: 'Ese archivo no es de audio.' }));
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setErrors((e) => ({ ...e, audio: 'El audio debe pesar 50 MB o menos.' }));
      return;
    }
    replaceAudio(file);
  }

  async function handleVideo(video: File | undefined) {
    if (!video) return;
    const fail = (message: string) => setErrors((e) => ({ ...e, audio: message }));
    replaceAudio(null);
    if (!VIDEO_TYPES.includes(video.type)) return fail('Usa un vídeo MP4, WebM o MOV.');
    if (video.size > MAX_VIDEO_BYTES) return fail('El vídeo debe pesar 50 MB o menos.');

    const controller = new AbortController();
    extractionRef.current = controller;
    setErrors((e) => ({ ...e, audio: undefined }));
    setExtracting({ name: video.name, progress: 0 });
    try {
      const extracted = await extractAudio(
        video,
        (progress) => !controller.signal.aborted && setExtracting({ name: video.name, progress }),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (extracted.size > MAX_AUDIO_BYTES) throw new Error('El audio extraído pesa más de 50 MB.');
      replaceAudio(extracted, video);
    } catch (err) {
      if (controller.signal.aborted) return;
      setExtracting(null);
      fail(err instanceof Error ? err.message : 'No se pudo sacar el audio del vídeo.');
    }
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!title.trim()) next.title = 'Escribe un título.';
    if (!audio) next.audio = 'Sube un audio o un vídeo, o graba la reunión.';
    if (!workspaceId) next.workspace = 'Elige un workspace: no hay reuniones privadas.';
    setErrors(next);
    if (next.title || next.audio || next.workspace || !audio) return;

    setSubmitting(true);
    try {
      const meetingId = await createMeeting(
        userId,
        title.trim(),
        audio.file,
        workspaceId,
        audio.video ?? null,
      );
      notify('Reunión guardada. La transcripción aparecerá cuando esté lista.');
      onSubmitted();
      processMeeting(meetingId).then(
        () => {
          notify(`La transcripción de “${title.trim()}” está lista.`);
          onProcessed();
        },
        (err) =>
          notify(err instanceof Error ? err.message : 'No se pudo contactar con el servidor.'),
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo enviar la reunión.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <Field
        label="Título"
        icon={TextIcon}
        value={title}
        onChange={(v) => {
          setTitle(v);
          if (errors.title) setErrors((e) => ({ ...e, title: undefined }));
        }}
        error={errors.title}
        maxLength={200}
        autoFocus
      />

      <WorkspacePicker
        userId={userId}
        value={workspaceId}
        onChange={(id) => {
          setWorkspaceId(id);
          setErrors((prev) => ({ ...prev, workspace: undefined }));
        }}
        disabled={submitting}
        error={errors.workspace}
      />

      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="Origen de la reunión"
          value={mode}
          onChange={(next) => {
            // A half-processed video must not land in another tab.
            if (extracting) replaceAudio(null);
            setMode(next);
          }}
          disabled={recording || submitting}
          options={[
            { value: 'upload', label: 'Subir audio' },
            { value: 'video', label: 'Subir vídeo' },
            { value: 'record', label: 'Grabar' },
          ]}
        />

        {mode === 'record' ? (
          <AudioRecorder
            onRecorded={(file) => {
              replaceAudio(file);
              onUnsavedRecording(true);
            }}
            onRecordingChange={(next) => {
              setRecording(next);
              if (next) onUnsavedRecording(true);
            }}
            onError={notify}
          />
        ) : (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-primary/60 bg-background px-4 py-6 text-center text-dark focus-within:outline-2 focus-within:outline-primary active:bg-accent/30">
            {mode === 'video' ? (
              <VideoIcon size={30} className="text-primary" />
            ) : (
              <UploadIcon size={30} className="text-primary" />
            )}
            <span className="text-sm font-semibold">
              {mode === 'video' ? 'Elegir un vídeo' : 'Elegir un audio'}
            </span>
            <span className="text-xs text-muted">
              {mode === 'video'
                ? 'MP4, WebM o MOV, hasta 50 MB. El audio se extrae en tu navegador.'
                : 'MP3, WAV, M4A o WebM, hasta 50 MB.'}
            </span>
            <input
              key={mode}
              type="file"
              accept={mode === 'video' ? VIDEO_TYPES.join(',') : 'audio/*'}
              disabled={submitting}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (mode === 'video') void handleVideo(picked);
                else handleFile(picked);
                e.target.value = '';
              }}
            />
          </label>
        )}

        {extracting && (
          <div className="rounded-lg bg-background p-3" role="status">
            <div className="mb-2 flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-sm text-dark">
                Extrayendo el audio de {extracting.name}
              </p>
              <button
                type="button"
                onClick={() => replaceAudio(null)}
                className="shrink-0 rounded-md px-3 py-1 text-sm font-semibold text-primary hover:bg-light"
              >
                Cancelar
              </button>
            </div>
            <progress value={extracting.progress} max={1} className="h-1.5 w-full accent-primary" />
          </div>
        )}

        {audio && !recording && (
          <div className="rounded-lg bg-background p-3">
            <div className="mb-2 flex items-center gap-2">
              <p
                className="flex-1 truncate text-sm text-dark"
                title={(audio.video ?? audio.file).name}
              >
                {(audio.video ?? audio.file).name}
              </p>
              <button
                type="button"
                onClick={() => replaceAudio(null)}
                className="shrink-0 rounded-md px-3 py-1 text-sm font-semibold text-primary hover:bg-light"
              >
                Quitar
              </button>
            </div>
            <MediaPlayer key={audio.url} kind={audio.video ? 'video' : 'audio'} src={audio.url} />
            {audio.video && (
              <p className="mt-2 text-xs text-muted">
                Audio extraído: {(audio.file.size / 1024 / 1024).toFixed(1)} MB. Se envían el vídeo y
                el audio.
              </p>
            )}
          </div>
        )}

        {errors.audio && (
          <p role="alert" className="pl-1 text-xs text-red-700">
            {errors.audio}
          </p>
        )}
      </div>

      <SubmitButton loading={submitting} disabled={recording || !!extracting}>
        Guardar reunión
      </SubmitButton>
    </form>
  );
}
