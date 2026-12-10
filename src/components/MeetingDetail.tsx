import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import SegmentedControl from './SegmentedControl';
import TranscriptChat from './TranscriptChat';
import MarkdownText from './MarkdownText';
import EditableText from './EditableText';
import SpeakerMerge from './SpeakerMerge';
import { MergeIcon } from './Icons';
import MediaPlayer, { type MediaPlayerHandle } from './MediaPlayer';
import VoiceTimeline from './VoiceTimeline';
import Spinner from './Spinner';
import {
  canEdit,
  getAudioUrl,
  getVideoUrl,
  type Meeting,
  type MeetingPatch,
} from '../lib/meetings';
import {
  listSpeakers,
  mergeMentions,
  mergeSpeakers,
  parseTranscript,
  renameInTranscript,
  renameMentions,
  replaceTurnText,
  speakerColor,
  validateSpeakerName,
} from '../lib/speakers';
import {
  activeTurnAt,
  captionAt,
  findQuoteTurn,
  matchTurnTimes,
  parseSegments,
} from '../lib/transcriptTimes';

type View = 'bruto' | 'resumido';

interface MeetingDetailProps {
  meeting: Meeting;
  onSave: (patch: MeetingPatch) => Promise<void>;
  /** Asks the backend for the transcription again. */
  onTranscribe: () => Promise<void>;
}

export default function MeetingDetail({ meeting, onSave, onTranscribe }: MeetingDetailProps) {
  const [view, setView] = useState<View>('bruto');
  const [merging, setMerging] = useState(false);
  const text = view === 'bruto' ? meeting.texto_bruto : meeting.texto_resumido;
  const turns = parseTranscript(meeting.texto_bruto ?? '');
  const speakers = listSpeakers(turns);
  const segments = parseSegments(meeting.transcripcion);
  const turnTimes = matchTurnTimes(turns, segments);
  const hasTimes = turnTimes.some(Boolean);
  const quote = useSearchParams()[0].get('cita');
  const quoteIndex = quote ? findQuoteTurn(turns, quote) : -1;

  const playerRef = useRef<MediaPlayerHandle>(null);
  const [playback, setPlayback] = useState({ time: 0, playing: false, duration: 0 });
  const [captionsOn, setCaptionsOn] = useState(true);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const transcribe = async () => {
    setTranscribing(true);
    setTranscribeError(null);
    try {
      await onTranscribe();
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'No se pudo transcribir.');
    } finally {
      setTranscribing(false);
    }
  };

  const activeIndex =
    playback.playing || playback.time > 0 ? activeTurnAt(turnTimes, playback.time) : -1;
  const editable = canEdit(meeting);
  // Video meetings keep both files; the video is the one to play.
  const [videoFailed, setVideoFailed] = useState(false);
  const isVideo = !!meeting.video_path;
  const mediaPath = meeting.video_path ?? meeting.audio_path;

  const [media, setMedia] = useState<{ path: string; url?: string; error?: string } | null>(null);
  useEffect(() => {
    if (!mediaPath) return;
    let active = true;
    (isVideo ? getVideoUrl : getAudioUrl)(mediaPath).then(
      (url) => active && setMedia({ path: mediaPath, url }),
      (err: Error) => active && setMedia({ path: mediaPath, error: err.message }),
    );
    return () => {
      active = false;
    };
  }, [mediaPath, isVideo]);

  const current = media?.path === mediaPath ? media : null;
  const seek = current?.url ? (s: number) => playerRef.current?.seek(s) : undefined;

  const spoken = activeIndex >= 0 ? turns[activeIndex] : undefined;
  const captionText =
    isVideo && captionsOn && spoken ? captionAt(segments, spoken.text, playback.time) : null;
  const caption = captionText && spoken && (
    <p className="media-caption">
      {spoken.speaker && (
        <strong style={{ color: speakerColor(speakers.indexOf(spoken.speaker)) }}>
          {spoken.speaker}
        </strong>
      )}
      <span>{captionText}</span>
    </p>
  );

  const renameSpeaker = (from: string) => (to: string) =>
    onSave({
      texto_bruto: renameInTranscript(meeting.texto_bruto ?? '', from, to),
      ...(meeting.texto_resumido && {
        texto_resumido: renameMentions(meeting.texto_resumido, from, to),
      }),
    });

  const merge = (from: string[], into: string) =>
    onSave({
      texto_bruto: mergeSpeakers(meeting.texto_bruto ?? '', from, into),
      ...(meeting.texto_resumido && {
        texto_resumido: mergeMentions(meeting.texto_resumido, from, into),
      }),
    });

  return (
    <div className={`flex flex-col lg:h-full lg:min-h-0 ${isVideo ? 'has-video' : ''}`}>
      {videoFailed && (
        <p role="status" className="px-4 pt-3 text-sm text-dark lg:px-5">
          Este navegador no puede mostrar la imagen de este vídeo. Prueba con otro navegador.
        </p>
      )}
      {mediaPath && (
        // Stays put while the transcript scrolls: sticky on phones, its own row on desktop.
        <section
          aria-label={isVideo ? 'Vídeo' : 'Audio'}
          className="sticky top-0 z-10 flex shrink-0 flex-col gap-2 border-b border-accent bg-surface px-4 py-3 lg:static lg:px-5"
        >
          {current?.url ? (
            <>
              <MediaPlayer
                key={current.url}
                ref={playerRef}
                kind={isVideo ? 'video' : 'audio'}
                src={current.url}
                caption={caption}
                actions={
                  isVideo &&
                  hasTimes && (
                    <button
                      type="button"
                      aria-pressed={captionsOn}
                      onClick={() => setCaptionsOn((on) => !on)}
                      title="Subtítulos"
                      aria-label="Subtítulos"
                      className={`flex h-9 shrink-0 items-center rounded-lg px-2 text-xs font-bold ${
                        captionsOn ? 'marker' : 'hover:bg-white/15'
                      }`}
                    >
                      CC
                    </button>
                  )
                }
                onError={isVideo ? () => setVideoFailed(true) : undefined}
                onProgress={(time, playing, duration) => setPlayback({ time, playing, duration })}
              />
              {hasTimes && speakers.length > 0 && (
                <VoiceTimeline
                  turns={turns}
                  speakers={speakers}
                  times={turnTimes}
                  duration={playback.duration}
                  time={playback.time}
                  onSeek={seek}
                />
              )}
            </>
          ) : current?.error ? (
            <p className="text-sm text-red-700">
              No se pudo cargar {isVideo ? 'el vídeo' : 'el audio'}: {current.error}
            </p>
          ) : (
            <p className="text-sm italic text-primary">
              Cargando {isVideo ? 'vídeo' : 'audio'}…
            </p>
          )}
        </section>
      )}

      <div className="flex flex-col gap-4 px-4 py-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-5">
        {speakers.length > 0 && (
          <section aria-label="Speakers">
            <div className="mb-1.5 flex items-center gap-2">
              <h3 className="flex-1 text-xs font-semibold text-primary">
                Hablantes · {speakers.length}
              </h3>
              {editable && speakers.length >= 2 && !merging && (
                <button
                  type="button"
                  onClick={() => setMerging(true)}
                  title="Junta hablantes que la transcripción separó por error"
                  className="flex h-9 items-center gap-1.5 rounded-xl border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark shadow-sm transition hover:bg-light active:scale-[0.98]"
                >
                  <MergeIcon size={16} className="text-primary" />
                  Unificar hablantes
                </button>
              )}
            </div>
            <ul className="flex flex-wrap gap-2">
              {speakers.map((name, i) => (
                <li
                  key={i}
                  className="flex max-w-full items-center gap-2 rounded-xl bg-background py-0.5 pl-3 pr-1 text-sm font-semibold text-dark"
                >
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: speakerColor(i) }}
                  />
                  {editable ? (
                    <EditableText
                      value={name}
                      label={`name of ${name}`}
                      maxLength={40}
                      validate={(v) => validateSpeakerName(v, name, speakers)}
                      onSave={renameSpeaker(name)}
                    />
                  ) : (
                    <span className="truncate py-1.5 pr-2">{name}</span>
                  )}
                </li>
              ))}
            </ul>
            {merging && editable && (
              <SpeakerMerge
                speakers={speakers}
                onMerge={merge}
                onDone={() => setMerging(false)}
              />
            )}
          </section>
        )}

      {editable && meeting.audio_path && !!meeting.texto_bruto?.trim() && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {transcribeError && (
            <p role="alert" className="text-sm text-red-700">
              {transcribeError}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Se sustituirá el texto actual, incluidos los cambios que hayas hecho.')) {
                void transcribe();
              }
            }}
            disabled={transcribing}
            className="flex h-9 items-center gap-2 rounded-lg border border-accent px-3 text-sm font-semibold text-primary hover:border-primary disabled:opacity-60"
          >
            {transcribing && <Spinner className="size-4 text-primary" />}
            {transcribing ? 'Transcribiendo…' : 'Volver a transcribir'}
          </button>
        </div>
      )}

        <SegmentedControl
          label="Texto que se muestra"
          value={view}
          onChange={setView}
          options={[
            { value: 'bruto', label: 'Texto bruto' },
            { value: 'resumido', label: 'Texto resumido' },
          ]}
        />

        {!text?.trim() ? (
          <div className="flex flex-col items-start gap-3 rounded-lg bg-background p-4">
            <p className="text-sm italic text-primary">Todavía no hay texto.</p>
            {editable && meeting.audio_path && !meeting.texto_bruto?.trim() && (
              <button
                type="button"
                onClick={transcribe}
                disabled={transcribing}
                className="flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
              >
                {transcribing && <Spinner className="size-4 text-on-primary" />}
                {transcribing ? 'Transcribiendo…' : 'Transcribir'}
              </button>
            )}
            {transcribeError && (
              <p role="alert" className="text-sm text-red-700">
                {transcribeError}
              </p>
            )}
          </div>
        ) : view === 'bruto' ? (
          <TranscriptChat
            text={text}
            onEditTurn={
              editable
                ? (i, value) =>
                    onSave({ texto_bruto: replaceTurnText(meeting.texto_bruto ?? '', i, value) })
                : undefined
            }
            times={hasTimes ? turnTimes : undefined}
            activeIndex={activeIndex}
            highlightIndex={quoteIndex}
            playing={playback.playing}
            onSeek={seek}
          />
        ) : (
          <MarkdownText text={text} />
        )}
      </div>
    </div>
  );
}
