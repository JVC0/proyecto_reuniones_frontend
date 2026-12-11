import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { ExpandIcon, PauseIcon, PlayIcon } from './Icons';
import { formatClock } from '../lib/format';

export interface MediaPlayerHandle {
  seek: (seconds: number, play?: boolean) => void;
}

interface MediaPlayerProps {
  src: string;
  kind?: 'audio' | 'video';
  /** Drawn over the picture; only used for video. */
  caption?: ReactNode;
  /** Extra buttons at the end of the control bar. */
  actions?: ReactNode;
  className?: string;
  ref?: Ref<MediaPlayerHandle>;
  onProgress?: (seconds: number, playing: boolean, duration: number) => void;
  /** The file can't be played, or it is a video whose picture can't be decoded. */
  onError?: () => void;
}

export default function MediaPlayer({
  src,
  kind = 'audio',
  caption,
  actions,
  className = '',
  ref,
  onProgress,
  onError,
}: MediaPlayerProps) {
  const mediaRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useImperativeHandle(ref, () => ({
    seek(seconds, play = true) {
      const media = mediaRef.current;
      if (!media) return;
      media.currentTime = Math.max(0, seconds);
      setTime(media.currentTime);
      if (play && media.paused) media.play().catch(() => setPlaying(false));
    },
  }));

  const report = (media: HTMLMediaElement) => {
    if (!Number.isFinite(media.duration)) return;
    onProgress?.(media.currentTime, !media.paused && !media.ended, media.duration);
  };

  const toggle = () => {
    const media = mediaRef.current;
    if (!media) return;
    if (media.paused) media.play().catch(() => setPlaying(false));
    else media.pause();
  };

  // Recordings made in the browser report an infinite duration until sought to the end.
  const onLoadedMetadata = () => {
    const media = mediaRef.current;
    if (!media) return;
    // Unsupported video codecs (HEVC in some browsers) load as sound only, without an error.
    if (kind === 'video' && !media.videoWidth) onError?.();
    if (media.duration === Infinity) {
      const fix = () => {
        media.removeEventListener('timeupdate', fix);
        media.currentTime = 0;
        setDuration(media.duration);
      };
      media.addEventListener('timeupdate', fix);
      media.currentTime = 1e101;
    } else {
      setDuration(media.duration);
      report(media);
    }
  };

  const events = {
    src,
    preload: 'metadata' as const,
    onError,
    onLoadedMetadata,
    onDurationChange: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const d = e.currentTarget.duration;
      if (Number.isFinite(d)) setDuration(d);
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      setTime(e.currentTarget.currentTime);
      report(e.currentTarget);
    },
    onSeeked: (e: React.SyntheticEvent<HTMLMediaElement>) => report(e.currentTarget),
    onPlay: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      setPlaying(true);
      report(e.currentTarget);
    },
    onPause: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      setPlaying(false);
      report(e.currentTarget);
    },
    onEnded: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      setPlaying(false);
      report(e.currentTarget);
    },
  };

  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  const video = kind === 'video';

  const controls = (
    <div
      className={`flex items-center gap-3 ${video ? 'video-controls w-full shrink-0 px-3 py-1.5 text-white' : ''}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pausar' : 'Reproducir'}
        className={`flex shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
          video ? 'size-9 hover:bg-white/15' : 'size-11 bg-primary text-on-primary'
        }`}
      >
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} className="translate-x-px" />}
      </button>
      <input
        type="range"
        aria-label="Posición"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        disabled={!duration}
        onChange={(e) => {
          const media = mediaRef.current;
          if (media) media.currentTime = Number(e.target.value);
          setTime(Number(e.target.value));
        }}
        className="media-range min-w-0 flex-1"
        style={{ ['--progress' as string]: `${progress}%` }}
      />
      <span className={`shrink-0 text-xs font-semibold tabular-nums ${video ? '' : 'text-dark'}`}>
        {formatClock(time)} / {formatClock(duration)}
      </span>
      {actions}
      {video && (
        <button
          type="button"
          // The whole stage goes fullscreen so the captions come along.
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (stageRef.current?.requestFullscreen) void stageRef.current.requestFullscreen();
            else
              (mediaRef.current as { webkitEnterFullscreen?: () => void })?.webkitEnterFullscreen?.();
          }}
          aria-label="Pantalla completa"
          title="Pantalla completa"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
        >
          <ExpandIcon size={18} />
        </button>
      )}
    </div>
  );

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {video ? (
        <div ref={stageRef} className="media-stage flex flex-col overflow-hidden rounded-lg bg-black">
          <div className="relative flex min-h-0 items-center justify-center">
            <video ref={mediaRef} {...events} playsInline onClick={toggle} className="w-full" />
            {caption && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
                {caption}
              </div>
            )}
          </div>
          {controls}
        </div>
      ) : (
        <>
          <audio ref={mediaRef as Ref<HTMLAudioElement>} {...events} />
          {controls}
        </>
      )}
    </div>
  );
}
