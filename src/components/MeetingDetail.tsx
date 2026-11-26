import { useEffect, useRef, useState } from 'react';
import SegmentedControl from './SegmentedControl';
import TranscriptChat from './TranscriptChat';
import MarkdownText from './MarkdownText';
import EditableText from './EditableText';
import AudioPlayer, { type AudioPlayerHandle } from './AudioPlayer';
import { canEdit, getAudioUrl, type Meeting, type MeetingPatch } from '../lib/meetings';
import { formatDate } from '../lib/format';
import {
  listSpeakers,
  parseTranscript,
  renameInTranscript,
  renameMentions,
  replaceTurnText,
  speakerColor,
  validateSpeakerName,
} from '../lib/speakers';
import { activeTurnAt, matchTurnTimes, parseSegments } from '../lib/transcriptTimes';

type View = 'bruto' | 'resumido';

interface MeetingDetailProps {
  meeting: Meeting;
  onSave: (patch: MeetingPatch) => Promise<void>;
}

export default function MeetingDetail({ meeting, onSave }: MeetingDetailProps) {
  const [view, setView] = useState<View>('bruto');
  const text = view === 'bruto' ? meeting.texto_bruto : meeting.texto_resumido;
  const turns = parseTranscript(meeting.texto_bruto ?? '');
  const speakers = listSpeakers(turns);
  const turnTimes = matchTurnTimes(turns, parseSegments(meeting.transcripcion));
  const hasTimes = turnTimes.some(Boolean);

  const playerRef = useRef<AudioPlayerHandle>(null);
  const [playback, setPlayback] = useState({ time: 0, playing: false });

  const activeIndex =
    playback.playing || playback.time > 0 ? activeTurnAt(turnTimes, playback.time) : -1;
  const editable = canEdit(meeting);
  const audioPath = meeting.audio_path;

  const [audio, setAudio] = useState<{ path: string; url?: string; error?: string } | null>(null);
  useEffect(() => {
    if (!audioPath) return;
    let active = true;
    getAudioUrl(audioPath).then(
      (url) => active && setAudio({ path: audioPath, url }),
      (err: Error) => active && setAudio({ path: audioPath, error: err.message }),
    );
    return () => {
      active = false;
    };
  }, [audioPath]);

  const current = audio?.path === audioPath ? audio : null;

  const renameSpeaker = (from: string) => (to: string) =>
    onSave({
      texto_bruto: renameInTranscript(meeting.texto_bruto ?? '', from, to),
      ...(meeting.texto_resumido && {
        texto_resumido: renameMentions(meeting.texto_resumido, from, to),
      }),
    });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-primary">
        <time dateTime={meeting.created_at}>{formatDate(meeting.created_at)}</time>
        {!editable && <span> · Read only ({meeting.role})</span>}
      </p>

      {audioPath && (
        <section aria-label="Audio" className="sticky -top-5 z-10 -mx-5 bg-light px-5 py-2">
          {current?.url ? (
            <AudioPlayer
              key={current.url}
              ref={playerRef}
              src={current.url}
              onProgress={(time, playing) => setPlayback({ time, playing })}
            />
          ) : current?.error ? (
            <p className="text-sm text-red-700">Could not load the audio: {current.error}</p>
          ) : (
            <p className="text-sm italic text-primary">Loading audio…</p>
          )}
        </section>
      )}

      {speakers.length > 0 && (
        <section aria-label="Speakers">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
            Hablantes
          </h3>
          <ul className="flex flex-wrap gap-2">
            {speakers.map((name, i) => (
              <li
                key={i}
                className="flex max-w-full items-center gap-2 rounded-2xl bg-background py-0.5 pl-3 pr-1 text-sm font-semibold text-dark"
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
        </section>
      )}

      <SegmentedControl
        label="Text to show"
        value={view}
        onChange={setView}
        options={[
          { value: 'bruto', label: 'Texto bruto' },
          { value: 'resumido', label: 'Texto resumido' },
        ]}
      />

      {!text?.trim() ? (
        <p className="rounded-[14px] bg-background p-4 text-sm italic text-primary">
          No text available yet.
        </p>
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
          playing={playback.playing}
          onSeek={current?.url ? (s) => playerRef.current?.seek(s) : undefined}
        />
      ) : (
        <MarkdownText text={text} />
      )}
    </div>
  );
}
