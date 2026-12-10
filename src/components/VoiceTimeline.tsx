import { speakerColor, type Turn } from '../lib/speakers';
import type { TurnTime } from '../lib/transcriptTimes';
import { formatClock } from '../lib/format';

interface VoiceTimelineProps {
  turns: Turn[];
  speakers: string[];
  times: (TurnTime | null)[];
  duration: number;
  time: number;
  onSeek?: (seconds: number) => void;
}

/** Who spoke when, drawn to the length of the recording. */
export default function VoiceTimeline({
  turns,
  speakers,
  times,
  duration,
  time,
  onSeek,
}: VoiceTimelineProps) {
  const total = duration || Math.max(0, ...times.map((t) => t?.end ?? 0));
  if (total <= 0) return null;
  const percent = (seconds: number) => `${Math.min(100, (seconds / total) * 100)}%`;

  return (
    // A pointer shortcut: keyboard users have the position slider and the timestamps.
    <div
      aria-hidden
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onSeek?.(((e.clientX - box.left) / box.width) * total);
      }}
      title="Quién habló y cuándo. Pulsa para saltar a ese momento."
      className={`relative h-6 overflow-hidden rounded-md bg-light ${onSeek ? 'cursor-pointer' : ''}`}
    >
      {turns.map((turn, i) => {
        const t = times[i];
        if (!t) return null;
        const index = speakers.indexOf(turn.speaker);
        return (
          <span
            key={i}
            title={`${turn.speaker} · ${formatClock(t.start)}`}
            className="absolute inset-y-1 min-w-px rounded-[2px]"
            style={{
              left: percent(t.start),
              width: percent(t.end - t.start),
              backgroundColor: index >= 0 ? speakerColor(index) : 'var(--t-muted)',
              opacity: time >= t.start && time < t.end ? 1 : 0.55,
            }}
          />
        );
      })}
      <span className="absolute inset-y-0 w-0.5 bg-dark" style={{ left: percent(time) }} />
    </div>
  );
}
