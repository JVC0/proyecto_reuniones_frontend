import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { PauseIcon, PlayIcon } from './Icons';
import { formatClock } from '../lib/format';

export interface AudioPlayerHandle {
  seek: (seconds: number, play?: boolean) => void;
}

interface AudioPlayerProps {
  src: string;
  className?: string;
  ref?: Ref<AudioPlayerHandle>;
  onProgress?: (seconds: number, playing: boolean) => void;
}

export default function AudioPlayer({ src, className = '', ref, onProgress }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useImperativeHandle(ref, () => ({
    seek(seconds, play = true) {
      const a = audioRef.current;
      if (!a) return;
      a.currentTime = Math.max(0, seconds);
      setTime(a.currentTime);
      if (play && a.paused) a.play().catch(() => setPlaying(false));
    },
  }));

  const report = (a: HTMLAudioElement) => {
    if (!Number.isFinite(a.duration)) return;
    onProgress?.(a.currentTime, !a.paused && !a.ended);
  };

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => setPlaying(false));
    else a.pause();
  };

  const onLoadedMetadata = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.duration === Infinity) {
      const fix = () => {
        a.removeEventListener('timeupdate', fix);
        a.currentTime = 0;
        setDuration(a.duration);
      };
      a.addEventListener('timeupdate', fix);
      a.currentTime = 1e101;
    } else {
      setDuration(a.duration);
    }
  };

  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div
      className={`flex items-center gap-3 rounded-[14px] border border-accent bg-light px-2 py-2 ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={onLoadedMetadata}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
          report(e.currentTarget);
        }}
        onSeeked={(e) => report(e.currentTarget)}
        onPlay={(e) => {
          setPlaying(true);
          report(e.currentTarget);
        }}
        onPause={(e) => {
          setPlaying(false);
          report(e.currentTarget);
        }}
        onEnded={(e) => {
          setPlaying(false);
          report(e.currentTarget);
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : 'Play'}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-sm transition active:scale-95"
      >
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} className="translate-x-px" />}
      </button>
      <input
        type="range"
        aria-label="Seek"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        disabled={!duration}
        onChange={(e) => {
          const a = audioRef.current;
          if (a) a.currentTime = Number(e.target.value);
          setTime(Number(e.target.value));
        }}
        className="audio-range min-w-0 flex-1"
        style={{ ['--progress' as string]: `${progress}%` }}
      />
      <span className="shrink-0 pr-2 text-xs font-semibold tabular-nums text-dark">
        {formatClock(time)} / {formatClock(duration)}
      </span>
    </div>
  );
}
