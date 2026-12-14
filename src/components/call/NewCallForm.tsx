import { useContext, useId, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import Spinner from '../Spinner';
import WorkspacePicker from '../WorkspacePicker';
import { CloseIcon, LinkIcon } from '../Icons';
import {
  createCall,
  findAccounts,
  type Account,
  inviteLink,
  newCallCode,
  TEST_SERVER,
} from '../../lib/calls';
import { ModalFooterContext } from '../../lib/modalFooter';
import { canWriteTo } from '../../lib/workspaces';
import { useWorkspaces } from '../../lib/workspacesContext';

interface NewCallFormProps {
  userId: string;
  notify: (text: string) => void;
  /** La llamada se ha programado: se cierra el diálogo sin entrar. */
  onScheduled: () => void;
  onCancel: () => void;
  defaultWorkspaceId?: string | null;
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const controlClass =
  'h-11 w-full rounded-lg border border-accent bg-surface px-3 text-[15px] text-dark outline-hidden focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60';

const labelClass = 'text-sm font-semibold text-dark';

export default function NewCallForm({
  userId,
  notify,
  onScheduled,
  onCancel,
  defaultWorkspaceId = null,
}: NewCallFormProps) {
  const writable = useWorkspaces().workspaces.filter(canWriteTo);
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [workspaceId, setWorkspaceId] = useState(
    defaultWorkspaceId && writable.some((w) => w.id === defaultWorkspaceId) ? defaultWorkspaceId : '',
  );
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [scheduledAt, setScheduledAt] = useState('');
  const [invitees, setInvitees] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  // Nombre de usuario de cada correo ya comprobado.
  const [names, setNames] = useState<Record<string, string>>({});
  const [record, setRecord] = useState(true);
  const [recordVideo, setRecordVideo] = useState(false);
  const [transcribe, setTranscribe] = useState(true);
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [code] = useState(newCallCode);
  const [errors, setErrors] = useState<{ title?: string; when?: string; invitees?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const link = inviteLink(code);
  const footer = useContext(ModalFooterContext);
  const formId = useId();

  /** Devuelve la lista con lo escrito ya dentro, o null si algún correo no vale. */
  async function commitDraft(): Promise<string[] | null> {
    const typed = draft;
    const emails = typed.toLowerCase().split(/[\s,;]+/).filter(Boolean);
    const fail = (text: string) => {
      setErrors((e) => ({ ...e, invitees: text }));
      return null;
    };
    if (emails.some((e) => !EMAIL.test(e))) return fail('Revisa el correo: no parece válido.');
    if (emails.length > 0) {
      let found: Account[];
      try {
        found = await findAccounts(emails);
      } catch (err) {
        return fail(err instanceof Error ? err.message : 'No se pudo comprobar el correo.');
      }
      const known = Object.fromEntries(found.map((a) => [a.email, a.username]));
      const missing = emails.filter((e) => !(e in known));
      if (missing.length > 0) {
        return fail(
          `No hay ninguna cuenta con ${missing.join(', ')}. Sin cuenta solo se entra con el enlace.`,
        );
      }
      setNames((n) => ({ ...n, ...known }));
      setInvitees((list) => [...new Set([...list, ...emails])]);
      // Si mientras tanto se ha escrito otra cosa, no se borra.
      setDraft((current) => (current === typed ? '' : current));
    }
    setErrors((e) => ({ ...e, invitees: undefined }));
    return [...new Set([...invitees, ...emails])];
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault();
      void commitDraft();
    } else if (e.key === 'Backspace' && !draft && invitees.length > 0) {
      setInvitees(invitees.slice(0, -1));
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      notify('Enlace copiado. Funcionará cuando crees la llamada.');
    } catch {
      notify(`No se pudo copiar. El enlace es ${link}`);
    }
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const invited = await commitDraft();
    if (!invited) return;
    const next: typeof errors = {};
    if (!title.trim()) next.title = 'Escribe un título.';
    const date = when === 'later' ? new Date(scheduledAt) : null;
    if (date && !(date.getTime() > Date.now())) next.when = 'Elige una fecha y hora futuras.';
    setErrors(next);
    if (next.title || next.when) return;

    setSubmitting(true);
    try {
      const created = await createCall({
        codigo: code,
        titulo: title.trim(),
        workspace_id: workspaceId || null,
        programada_para: date ? date.toISOString() : null,
        invitados: invited,
        grabar: record,
        grabar_video: recordVideo,
        transcribir: transcribe,
        sala_espera: waitingRoom,
      });
      if (date) {
        notify('Llamada programada. Comparte el enlace con tus invitados.');
        onScheduled();
      } else {
        navigate(TEST_SERVER ? `/l/${code}` : `/llamadas/${created.meeting_id}`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo crear la llamada.');
      setSubmitting(false);
    }
  }

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className={labelClass}>Título</span>
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
          }}
          aria-invalid={!!errors.title}
          maxLength={200}
          autoFocus
          placeholder="Revisión de propuesta"
          className={`${controlClass} placeholder:text-primary/50 aria-invalid:border-red-700`}
        />
        {errors.title && (
          <span role="alert" className="text-xs text-red-700">
            {errors.title}
          </span>
        )}
      </label>

      <div className="grid gap-3 min-[480px]:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="call-when" className={labelClass}>
            Cuándo
          </label>
          <select
            id="call-when"
            value={when}
            onChange={(e) => setWhen(e.target.value as 'now' | 'later')}
            className={controlClass}
          >
            <option value="now">Ahora</option>
            <option value="later">Programar…</option>
          </select>
        </div>

        <WorkspacePicker
          userId={userId}
          value={workspaceId}
          onChange={setWorkspaceId}
          disabled={submitting}
          compact
        />

        {when === 'later' && (
          <div className="flex flex-col gap-1.5 min-[480px]:col-span-2">
            <input
              type="datetime-local"
              aria-label="Fecha y hora"
              aria-invalid={!!errors.when}
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className={controlClass}
            />
            {errors.when && (
              <p role="alert" className="text-xs text-red-700">
                {errors.when}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="call-invitees" className={labelClass}>
          Invitados
        </label>
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-accent bg-surface p-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
          {invitees.map((email) => {
            return (
              <span
                key={email}
                title={email}
                className="flex max-w-full items-center gap-1.5 rounded-full bg-light py-1 pl-3 pr-1 text-sm text-dark"
              >
                <span className="truncate">{names[email] ?? email}</span>
                <button
                  type="button"
                  aria-label={`Quitar ${email}`}
                  onClick={() => setInvitees(invitees.filter((i) => i !== email))}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-black/10"
                >
                  <CloseIcon size={14} />
                </button>
              </span>
            );
          })}
          <input
            id="call-invitees"
            type="email"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => void commitDraft()}
            placeholder="Añadir correo… (sin cuenta: pásales el enlace)"
            className="h-7.5 min-w-40 flex-1 bg-transparent px-1.5 text-[15px] text-dark outline-hidden placeholder:text-primary/70"
          />
        </div>
        {errors.invitees && (
          <p role="alert" className="text-xs text-red-700">
            {errors.invitees}
          </p>
        )}
      </div>

      <div className="divide-y divide-accent rounded-lg border border-accent">
        <Switch
          label="Grabar automáticamente"
          hint="Se graba desde que empieza la llamada"
          checked={record}
          onChange={setRecord}
        />
        <Switch
          label="Grabar también el vídeo"
          hint={recordVideo ? 'Se guardan el audio y el vídeo' : 'Solo se guarda el audio'}
          checked={recordVideo}
          onChange={setRecordVideo}
        />
        <Switch
          label="Transcribir al terminar"
          hint="Sabrá quién dijo qué"
          checked={transcribe}
          onChange={setTranscribe}
        />
        <Switch
          label="Sala de espera para externos"
          hint="Tú los admites antes de entrar"
          checked={waitingRoom}
          onChange={setWaitingRoom}
        />
      </div>

      {footer &&
        createPortal(
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyLink}
              title={link}
              aria-label="Copiar enlace de invitación"
              className="mr-auto flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-primary hover:bg-light min-[480px]:px-3"
            >
              <LinkIcon size={18} />
              <span className="hidden min-[480px]:inline">Copiar enlace</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-lg border border-accent bg-surface px-4 text-sm font-semibold text-dark hover:bg-light"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form={formId}
              disabled={submitting}
              className="flex h-11 min-w-36 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary transition active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? <Spinner /> : when === 'now' ? 'Crear y entrar' : 'Programar llamada'}
            </button>
          </div>,
          footer,
        )}
    </form>
  );
}

interface SwitchProps {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Switch({ label, hint, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 px-3.5 py-2 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-dark">{label}</span>
        <span className="block text-xs text-primary">{hint}</span>
      </span>
      <span
        aria-hidden
        className={`relative h-6.5 w-11 shrink-0 rounded-full transition ${checked ? 'bg-primary' : 'bg-accent'}`}
      >
        <span
          className={`absolute top-0.75 size-5 rounded-full bg-white shadow transition-all ${checked ? 'left-5.25' : 'left-0.75'}`}
        />
      </span>
    </button>
  );
}
