import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import {
  listSpeakers,
  parseTranscript,
  speakerColor,
  speakerInitial,
  validateTurnText,
} from '../../lib/meetings/speakers';
import type { TurnTime } from '../../lib/meetings/transcriptTimes';
import { formatClock } from '../../lib/shared/format';
import { ArrowDownIcon, CheckIcon, CloseIcon, PencilIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';

interface TranscriptChatProps {
  text: string;
  onEditTurn?: (turnIndex: number, newText: string) => Promise<void>;
  times?: (TurnTime | null)[];
  translations?: (string | null | undefined)[];
  live?: boolean;
  activeIndex?: number;
  highlightIndex?: number;
  playing?: boolean;
  onSeek?: (seconds: number) => void;
}

const BOTTOM_SLACK = 48;

export default function TranscriptChat({
  text,
  onEditTurn,
  times,
  translations,
  live = false,
  activeIndex = -1,
  highlightIndex = -1,
  playing = false,
  onSeek,
}: TranscriptChatProps) {
  const turns = parseTranscript(text);
  const speakers = listSpeakers(turns);
  const [editing, setEditing] = useState<number | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const hasTranslations = !!translations?.some((t) => t?.trim());
  const { listRef, atBottom, jumpToLatest } = useFollowBottom(text, speakers.length > 0);
  const { followAudio, resumeFollow } = useFollowAudio(listRef, activeIndex, playing);

  useEffect(() => {
    if (highlightIndex < 0) return;
    listRef.current?.children[highlightIndex]?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    });
  }, [listRef, highlightIndex]);

  const seek = (seconds: number) => {
    resumeFollow();
    onSeek?.(seconds);
  };

  const timeLabel = (i: number) => {
    const t = times?.[i];
    if (!t) return null;
    const clock = formatClock(t.start);
    return onSeek ? (
      <button
        type="button"
        onClick={() => seek(t.start)}
        aria-label={`Reproducir desde ${clock}`}
        title={`Reproducir desde ${clock}`}
        className="shrink-0 rounded-md px-1.5 py-0.5 text-xs tabular-nums text-(--t-muted) hover:bg-(--spk)/15 hover:text-(--t-text) focus-visible:outline-2 focus-visible:outline-(--t-accent)"
      >
        {clock}
      </button>
    ) : (
      <time className="shrink-0 px-1.5 text-xs tabular-nums text-(--t-muted)">{clock}</time>
    );
  };

  if (speakers.length === 0) {
    return (
      <div className="transcript">
        <p className="transcript-bubble">{text}</p>
      </div>
    );
  }

  return (
    <div className="transcript">
      {hasTranslations && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            role="switch"
            aria-checked={showTranslation}
            onClick={() => setShowTranslation((v) => !v)}
            className="flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium text-(--t-text) hover:bg-(--t-border) focus-visible:outline-2 focus-visible:outline-(--t-accent)"
          >
            <span
              aria-hidden
              className={`relative h-5 w-9 rounded-full transition-colors ${
                showTranslation ? 'bg-(--t-accent)' : 'bg-(--t-border)'
              }`}
            >
              <span
                className={`absolute top-0.5 size-4 rounded-full bg-(--t-bubble) shadow transition-transform ${
                  showTranslation ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            Mostrar traducción
          </button>
        </div>
      )}

      <ol ref={listRef} className="flex flex-col" aria-label="Transcripción">
        {turns.map((turn, i) => {
          const idx = speakers.indexOf(turn.speaker);
          const color = idx >= 0 ? speakerColor(idx) : 'var(--t-muted)';
          const startsGroup = i === 0 || turns[i - 1].speaker !== turn.speaker;

          const showHeader = !!turn.speaker && startsGroup;
          const isLive = live && i === turns.length - 1;
          const isActive = i === activeIndex;
          const translation = showTranslation ? translations?.[i]?.trim() : undefined;
          const isEditing = editing === i;

          return (
            <li
              key={i}
              className={`group flex flex-col items-start ${
                i === 0 ? '' : startsGroup ? 'mt-3.5' : 'mt-1'
              }`}
              style={{ '--spk': color } as CSSProperties}
            >
              {showHeader && (
                <div className="mb-1 flex min-w-0 max-w-full items-center gap-2">
                  <span
                    aria-hidden
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--spk) text-xs font-bold text-(--t-on-spk)"
                  >
                    {speakerInitial(turn.speaker)}
                  </span>
                  <span className="truncate text-[13px] font-semibold text-(--spk)">
                    {turn.speaker}
                  </span>
                  {timeLabel(i)}
                </div>
              )}

              {isEditing && onEditTurn ? (
                <TurnEditor
                  initial={turn.text}
                  hasSpeaker={!!turn.speaker}
                  onCancel={() => setEditing(null)}
                  onSave={async (value) => {
                    await onEditTurn(i, value);
                    setEditing(null);
                  }}
                />
              ) : (
                <div className="flex w-full items-center gap-1">
                  <p
                    className="transcript-bubble max-w-[88%] sm:max-w-[70%]"
                    data-live={isLive || undefined}
                    data-active={isActive || undefined}
                    data-highlight={i === highlightIndex || undefined}
                    aria-current={isActive || undefined}
                    aria-busy={isLive || undefined}
                  >
                    {turn.text}
                    {translation && (
                      <span className="mt-1 block text-[13px] not-italic text-(--t-muted)">
                        {translation}
                      </span>
                    )}
                  </p>

                  {!showHeader && timeLabel(i)}

                  {onEditTurn && !isLive && (
                    <button
                      type="button"
                      aria-label={`Editar ${turn.speaker || 'texto'}: ${turn.text.slice(0, 40)}`}
                      onClick={() => setEditing(i)}
                      disabled={editing !== null}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full text-(--t-muted) transition hover:bg-(--t-border) focus-visible:opacity-100 disabled:invisible group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                    >
                      <PencilIcon size={16} />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {playing && !followAudio && activeIndex >= 0 ? (
        <FloatingButton onClick={resumeFollow}>Seguir la reproducción</FloatingButton>
      ) : (
        !playing &&
        !atBottom && <FloatingButton onClick={jumpToLatest}>Ir al final</FloatingButton>
      )}
    </div>
  );
}

function FloatingButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <div className="pointer-events-none sticky bottom-3 flex h-0 justify-center">
      <button
        type="button"
        onClick={onClick}
        className="pointer-events-auto flex h-9 -translate-y-full items-center gap-1.5 rounded-full bg-(--t-accent) px-4 text-sm font-semibold text-(--t-on-accent) shadow-md"
      >
        <ArrowDownIcon size={16} />
        {children}
      </button>
    </div>
  );
}

function useFollowBottom(content: string, enabled: boolean) {
  const listRef = useRef<HTMLOListElement>(null);
  const followingRef = useRef(false);
  const [atBottom, setAtBottom] = useState(true);

  useEffect(() => {
    const list = listRef.current;
    if (!enabled || !list) return;
    const scroller = findScrollParent(list);
    const check = () => {
      const viewBottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
      const atEnd = list.getBoundingClientRect().bottom - viewBottom <= BOTTOM_SLACK;
      followingRef.current = atEnd;
      setAtBottom(atEnd);
    };
    check();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      target.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [enabled]);

  useLayoutEffect(() => {
    if (followingRef.current) {
      listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' });
    }
  }, [content]);

  const jumpToLatest = () => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  };

  return { listRef, atBottom, jumpToLatest };
}

function useFollowAudio(
  listRef: RefObject<HTMLOListElement | null>,
  activeIndex: number,
  playing: boolean,
) {
  const [followAudio, setFollowAudio] = useState(true);
  const playingRef = useRef(playing);

  const [prevPlaying, setPrevPlaying] = useState(playing);
  if (playing !== prevPlaying) {
    setPrevPlaying(playing);
    if (playing) setFollowAudio(true);
  }

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const target: HTMLElement | Window = findScrollParent(list) ?? window;
    const stop = () => {
      if (playingRef.current) setFollowAudio(false);
    };
    const onKey = (e: Event) => {
      const k = (e as globalThis.KeyboardEvent).key;
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(k)) stop();
    };
    target.addEventListener('wheel', stop, { passive: true });
    target.addEventListener('touchmove', stop, { passive: true });
    target.addEventListener('keydown', onKey);
    return () => {
      target.removeEventListener('wheel', stop);
      target.removeEventListener('touchmove', stop);
      target.removeEventListener('keydown', onKey);
    };
  }, [listRef]);

  useEffect(() => {
    if (!playing || !followAudio || activeIndex < 0) return;
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [listRef, activeIndex, playing, followAudio]);

  return { followAudio, resumeFollow: () => setFollowAudio(true) };
}

function findScrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

interface TurnEditorProps {
  initial: string;
  hasSpeaker: boolean;
  onSave: (value: string) => Promise<void>;
  onCancel: () => void;
}

function TurnEditor({ initial, hasSpeaker, onSave, onCancel }: TurnEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const value = draft.trim();
    if (value === initial.trim()) return onCancel();
    const problem = validateTurnText(value, hasSpeaker);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await onSave(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      onCancel();
    }
  };

  return (
    <div className="flex w-full flex-col gap-2 sm:max-w-[70%]">
      <textarea
        autoFocus
        aria-label="Editar texto"
        aria-invalid={!!error}
        value={draft}
        disabled={saving}
        rows={3}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const end = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(end, end);
        }}
        className="min-h-24 w-full resize-y rounded-lg border border-l-[3px] border-(--t-border) border-l-(--spk) bg-(--t-bubble) px-3.5 py-2 text-base leading-[1.45] text-(--t-text) outline-none field-sizing-content focus:ring-2 focus:ring-(--t-accent)"
      />
      {error && (
        <p role="alert" className="px-2 text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-(--t-text) hover:bg-(--t-border)"
        >
          <CloseIcon size={16} />
          Cancelar
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex h-9 min-w-24 items-center justify-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm disabled:opacity-60"
        >
          {saving ? (
            <Spinner className="size-4 text-on-primary" />
          ) : (
            <>
              <CheckIcon size={16} />
              Guardar
            </>
          )}
        </button>
      </div>
    </div>
  );
}
