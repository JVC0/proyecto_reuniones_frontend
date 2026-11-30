import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import Field from './Field';
import SubmitButton from './SubmitButton';
import AudioRecorder from './AudioRecorder';
import AudioPlayer from './AudioPlayer';
import SegmentedControl from './SegmentedControl';
import { TextIcon, UploadIcon } from './Icons';
import { createMeeting, MAX_AUDIO_BYTES } from '../lib/meetings';
import { processMeeting } from '../lib/backend';
import { canWriteTo } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface NewMeetingFormProps {
  userId: string;
  notify: (text: string) => void;
  onSubmitted: () => void;
  /** Workspace preselected in the form (e.g. the one being viewed). */
  defaultWorkspaceId?: string | null;
}


type Mode = 'upload' | 'record';


interface AudioSelection {
  file: File;
  url: string;
}


export default function NewMeetingForm({
  userId,
  notify,
  onSubmitted,
  defaultWorkspaceId = null,
}: NewMeetingFormProps) {
  const writable = useWorkspaces().workspaces.filter(canWriteTo);
  const [workspaceId, setWorkspaceId] = useState<string>(
    defaultWorkspaceId && writable.some((w) => w.id === defaultWorkspaceId) ? defaultWorkspaceId : '',
  );
  const [title, setTitle] = useState('');
  const [speakerCount, setSpeakerCount] = useState('');
  const [mode, setMode] = useState<Mode>('upload');
  const [audio, setAudio] = useState<AudioSelection | null>(null);
  const [recording, setRecording] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; audio?: string; speakers?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const audioRef = useRef<AudioSelection | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) URL.revokeObjectURL(audioRef.current.url);
    };
  }, []);


  function replaceAudio(file: File | null) {
    if (audioRef.current) URL.revokeObjectURL(audioRef.current.url);
    const next = file ? { file, url: URL.createObjectURL(file) } : null;
    audioRef.current = next;
    setAudio(next);
    if (file) setErrors((e) => ({ ...e, audio: undefined }));
  }

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.type && !file.type.startsWith('audio/')) {
      setErrors((e) => ({ ...e, audio: 'That file is not an audio file.' }));
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setErrors((e) => ({ ...e, audio: 'The audio must be 50 MB or smaller.' }));
      return;
    }
    replaceAudio(file);
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!title.trim()) next.title = 'Enter a title.';
    if (!audio) next.audio = 'Upload or record an audio.';
    const numHablantes = speakerCount.trim() ? Number(speakerCount) : null;
    if (numHablantes !== null && (!Number.isInteger(numHablantes) || numHablantes < 1)) {
      next.speakers = 'Pon un número entero mayor o igual que 1, o déjalo vacío.';
    }
    setErrors(next);
    if (next.title || next.audio || next.speakers || !audio) return;

    setSubmitting(true);
    try {
      const meetingId = await createMeeting(userId, title.trim(), audio.file, workspaceId || null);
      notify('Meeting saved. The transcription will appear when it is ready.');
      onSubmitted();
      processMeeting(meetingId, { numHablantes }).catch((err) =>
        notify(err instanceof Error ? err.message : 'Could not reach the backend.'),
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send the meeting.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <Field
        label="Title"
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

      {writable.length > 0 && (
        <label className="flex flex-col gap-1.5">
          <span className="pl-1 text-sm font-semibold text-dark">Compartir en</span>
          <select
            value={workspaceId}
            onChange={(e) => setWorkspaceId(e.target.value)}
            disabled={submitting}
            className="h-12 rounded-[14px] border border-accent bg-background px-3 text-base text-dark outline-hidden focus:border-2 focus:border-primary"
          >
            <option value="">Privada (solo yo)</option>
            {writable.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="pl-1 text-sm font-semibold text-dark">Número de hablantes</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          placeholder="Automático"
          value={speakerCount}
          onChange={(e) => {
            setSpeakerCount(e.target.value);
            if (errors.speakers) setErrors((er) => ({ ...er, speakers: undefined }));
          }}
          disabled={submitting}
          aria-invalid={!!errors.speakers}
          className="h-12 rounded-[14px] border border-accent bg-background px-3 text-base text-dark outline-hidden placeholder:text-primary/70 focus:border-2 focus:border-primary"
        />
        <span className="pl-1 text-xs text-primary">
          Déjalo vacío para detectarlo automáticamente (1 o más). Si luego sobran hablantes,
          podrás unificarlos en la reunión.
        </span>
        {errors.speakers && <span className="pl-1 text-xs text-red-700">{errors.speakers}</span>}
      </label>

      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="Audio source"
          value={mode}
          onChange={setMode}
          disabled={recording || submitting}
          options={[
            { value: 'upload', label: 'Upload audio' },
            { value: 'record', label: 'Record audio' },
          ]}
        />

        {mode === 'upload' ? (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[14px] border border-dashed border-primary/60 bg-background px-4 py-6 text-center text-dark active:bg-accent/30">
            <UploadIcon size={30} className="text-primary" />
            <span className="text-sm font-semibold">Choose an audio file</span>
            <span className="text-xs text-primary">MP3, WAV, M4A, WEBM…</span>
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        ) : (
          <AudioRecorder
            onRecorded={replaceAudio}
            onRecordingChange={setRecording}
            onError={notify}
          />
        )}

        {audio && !recording && (
          <div className="rounded-[14px] bg-background p-3">
            <div className="mb-2 flex items-center gap-2">
              <p className="flex-1 truncate text-sm text-dark" title={audio.file.name}>
                {audio.file.name}
              </p>
              <button
                type="button"
                onClick={() => replaceAudio(null)}
                className="shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-primary active:bg-accent/40"
              >
                Remove
              </button>
            </div>
            <AudioPlayer key={audio.url} src={audio.url} />
          </div>
        )}

        {errors.audio && <p className="pl-4 text-xs text-red-700">{errors.audio}</p>}
      </div>

      <SubmitButton loading={submitting} disabled={recording}>
        Submit
      </SubmitButton>
    </form>
  );
}
