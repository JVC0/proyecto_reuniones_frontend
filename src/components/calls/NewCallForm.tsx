import { useContext, useId, useState, type SubmitEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import {
  createCall,
  inviteLink,
  newCallCode,
  TEST_SERVER,
} from '../../lib/calls/calls';
import { ModalFooterContext } from '../../lib/shared/modalFooter';
import { nextSlot } from '../../lib/calls/schedule';
import { canWriteTo } from '../../lib/workspaces/workspaces';
import { useWorkspaces } from '../../lib/workspaces/workspacesContext';
import { LinkIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import WorkspacePicker from '../workspaces/WorkspacePicker';
import SchedulePicker, { type Schedule } from './SchedulePicker';
import Select from '../ui/Select';

interface NewCallFormProps {
  userId: string;
  notify: (text: string) => void;
  onScheduled: () => void;
  onCancel: () => void;
  defaultWorkspaceId?: string | null;
}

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
  const [workspaceId, setWorkspaceId] = useState(() =>
    defaultWorkspaceId && writable.some((w) => w.id === defaultWorkspaceId)
      ? defaultWorkspaceId
      : writable.length === 1
        ? writable[0].id
        : '',
  );
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [scheduled, setScheduled] = useState<Schedule>(() => nextSlot());
  const [record, setRecord] = useState(false);
  const [code] = useState(newCallCode);
  const [errors, setErrors] = useState<{ title?: string; when?: string; workspace?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const link = inviteLink(code);
  const footer = useContext(ModalFooterContext);
  const formId = useId();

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
    const next: typeof errors = {};
    if (!title.trim()) next.title = 'Escribe un título.';
    if (!workspaceId) next.workspace = 'Elige un workspace: no hay reuniones privadas.';
    const date = when === 'later' ? new Date(`${scheduled.day}T${scheduled.time}`) : null;
    if (date && !(date.getTime() > Date.now())) next.when = 'Elige una fecha y hora futuras.';
    setErrors(next);
    if (next.title || next.when || next.workspace) return;

    setSubmitting(true);
    try {
      const created = await createCall({
        codigo: code,
        titulo: title.trim(),
        workspace_id: workspaceId,
        programada_para: date ? date.toISOString() : null,
        invitados: [],
        grabar: record,
        grabar_video: false,
        transcribir: record,
        sala_espera: false,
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
          className={`${controlClass} placeholder:text-muted aria-invalid:border-red-700`}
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
          <Select<'now' | 'later'>
            id="call-when"
            value={when}
            onChange={setWhen}
            options={[
              { value: 'now', label: 'Ahora' },
              { value: 'later', label: 'Programar…' },
            ]}
            className={controlClass}
          />
        </div>

        <WorkspacePicker
          userId={userId}
          value={workspaceId}
          onChange={(id) => {
            setWorkspaceId(id);
            setErrors((prev) => ({ ...prev, workspace: undefined }));
          }}
          disabled={submitting}
          error={errors.workspace}
          compact
        />

        {when === 'later' && (
          <div className="flex flex-col gap-1.5 min-[480px]:col-span-2">
            <SchedulePicker value={scheduled} onChange={setScheduled} invalid={!!errors.when} />
            {errors.when && (
              <p role="alert" className="text-xs text-red-700">
                {errors.when}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-accent rounded-lg border border-accent">
        <Switch
          label="Grabar conversación"
          hint="Empieza sola al entrar y se transcribe al detenerla"
          checked={record}
          onChange={setRecord}
        />
        <Switch label="Grabar también el vídeo" hint="Solo se guarda el audio · Próximamente" />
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
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}

// Sin onChange se muestra desactivado.
function Switch({ label, hint, checked = false, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={!onChange}
      onClick={() => onChange?.(!checked)}
      className="flex w-full items-center gap-3 px-3.5 py-2 text-left disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-dark">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span
        aria-hidden
        className={`relative h-6.5 w-11 shrink-0 rounded-full ${checked ? 'bg-primary' : 'bg-accent'}`}
      >
        <span
          className={`absolute top-0.75 size-5 rounded-full bg-white shadow transition-all ${checked ? 'left-5.25' : 'left-0.75'}`}
        />
      </span>
    </button>
  );
}
