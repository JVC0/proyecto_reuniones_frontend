import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { askMeeting } from '../lib/backend';
import MarkdownText from './MarkdownText';
import PanelHeader from './PanelHeader';
import { RefreshIcon, SendIcon, SparkleIcon, TrashIcon } from './Icons';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

const SUGGESTIONS = [
  '¿Qué tareas se acordaron?',
  '¿Cuáles fueron los temas principales?',
  '¿Qué decisiones se tomaron?',
];

const storageKey = (meetingId: number) => `meeting-chat-${meetingId}`;

function loadMessages(meetingId: number): Message[] {
  try {
    const raw = sessionStorage.getItem(storageKey(meetingId));
    return raw ? (JSON.parse(raw) as Message[]) : [];
  } catch {
    return [];
  }
}

export default function MeetingChat({ meetingId }: { meetingId: number }) {
  const [messages, setMessages] = useState<Message[]>(() => loadMessages(meetingId));
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(meetingId), JSON.stringify(messages));
    } catch {
      /* storage unavailable */
    }
  }, [meetingId, messages]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages, pending]);

  const ask = async (question: string) => {
    const pregunta = question.trim();
    if (!pregunta || pending) return;
    setDraft('');
    setMessages((m) => [...m, { id: Date.now(), role: 'user', text: pregunta }]);
    setPending(true);
    try {
      const { respuesta } = await askMeeting(meetingId, pregunta);
      setMessages((m) => [
        ...m,
        { id: Date.now(), role: 'assistant', text: respuesta?.trim() || 'Sin respuesta.' },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          id: Date.now(),
          role: 'assistant',
          text: err instanceof Error ? err.message : 'No se pudo consultar la reunión',
          error: true,
        },
      ]);
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  };

  const retry = (index: number) => {
    const question = messages[index - 1];
    if (question?.role !== 'user') return;
    setMessages((m) => m.slice(0, index - 1));
    ask(question.text);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(draft);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      ask(draft);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader
        icon={<SparkleIcon size={18} />}
        title="Asistente de la reunión"
        subtitle="Respuestas basadas en la transcripción"
        action={
          messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              disabled={pending}
              aria-label="Borrar conversación"
              title="Borrar conversación"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-primary transition hover:bg-light active:bg-accent/50 disabled:opacity-40"
            >
              <TrashIcon size={18} />
            </button>
          )
        }
      />

      <div
        ref={listRef}
        className="flex flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5"
        aria-live="polite"
      >
        {messages.length === 0 && !pending && (
          <div className="m-auto flex w-full max-w-sm flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-light text-primary">
              <SparkleIcon size={24} />
            </span>
            <p className="mt-4 text-base font-semibold text-dark">¿Qué quieres saber?</p>
            <p className="mt-1 text-sm text-primary">
              Haz preguntas sobre lo que se habló en esta reunión.
            </p>
            <div className="mt-5 flex w-full flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => ask(s)}
                  className="rounded-xl border border-accent/70 bg-surface px-4 py-2.5 text-left text-sm text-dark transition hover:border-primary/50 hover:bg-background active:bg-light"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) =>
          msg.role === 'user' ? (
            <p
              key={msg.id}
              className="max-w-[85%] self-end whitespace-pre-wrap wrap-break-word rounded-2xl rounded-br-md bg-chrome px-4 py-2.5 text-[15px] leading-relaxed text-on-chrome shadow-sm"
            >
              {msg.text}
            </p>
          ) : (
            <div key={msg.id} className="flex max-w-full gap-2.5 self-start">
              <AssistantAvatar />
              {msg.error ? (
                <div
                  role="alert"
                  className="flex min-w-0 items-center gap-2 rounded-2xl rounded-tl-md border border-red-200 bg-red-50 py-1.5 pl-4 pr-1.5 text-sm text-red-800"
                >
                  <span className="min-w-0 wrap-break-word">{msg.text}</span>
                  <button
                    type="button"
                    onClick={() => retry(i)}
                    disabled={pending}
                    aria-label="Reintentar"
                    title="Reintentar"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full transition hover:bg-red-100 disabled:opacity-50"
                  >
                    <RefreshIcon size={16} />
                  </button>
                </div>
              ) : (
                <div className="assistant-answer min-w-0 flex-1">
                  <MarkdownText text={msg.text} />
                </div>
              )}
            </div>
          ),
        )}

        {pending && (
          <div className="flex gap-2.5 self-start" aria-label="Pensando">
            <AssistantAvatar />
            <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-accent/60 bg-background px-4 py-3">
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="size-1.5 animate-bounce rounded-full bg-primary"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="shrink-0 border-t border-accent/50 bg-surface p-3 sm:p-4">
        <div className="flex items-end gap-2 rounded-2xl border border-accent bg-surface p-1.5 pl-3.5 transition focus-within:border-primary focus-within:ring-3 focus-within:ring-accent/40">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={1000}
            placeholder="Pregunta algo sobre la reunión…"
            aria-label="Pregunta"
            className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[15px] text-dark outline-none field-sizing-content placeholder:text-primary/60"
          />
          <button
            type="submit"
            disabled={pending || !draft.trim()}
            aria-label="Enviar"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary transition hover:opacity-90 active:scale-95 disabled:bg-accent disabled:text-dark/50"
          >
            <SendIcon size={18} />
          </button>
        </div>
        <p className="mt-2 hidden px-1 text-[11px] text-primary/80 sm:block">
          Enter para enviar · Shift + Enter para nueva línea
        </p>
      </form>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
    >
      <SparkleIcon size={15} />
    </span>
  );
}
