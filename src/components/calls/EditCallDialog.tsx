import { useState, type SubmitEvent } from 'react';
import { rescheduleCall } from '../../lib/calls/calls';
import { localDayKey } from '../../lib/meetings/meetingFilters';
import { nextSlot, timeOf, TIMES } from '../../lib/calls/schedule';
import Modal from '../ui/Modal';
import Spinner from '../ui/Spinner';
import SchedulePicker, { type Schedule } from './SchedulePicker';

export interface EditableCall {
  meetingId: number;
  code: string;
  title: string;
  scheduledAt: string | null;
}

function initialSchedule(iso: string | null): Schedule {
  if (iso) {
    const date = new Date(iso);
    const time = timeOf(date);
    const day = localDayKey(date);
    if (TIMES.includes(time) && new Date(`${day}T${time}`).getTime() > Date.now()) {
      return { day, time };
    }
  }
  return nextSlot();
}

export default function EditCallDialog({
  call,
  onClose,
  onSaved,
  notify,
}: {
  call: EditableCall;
  onClose: () => void;
  onSaved: () => void;
  notify?: (text: string) => void;
}) {
  const [title, setTitle] = useState(call.title);
  const [schedule, setSchedule] = useState<Schedule>(() => initialSchedule(call.scheduledAt));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const date = new Date(`${schedule.day}T${schedule.time}`);
    if (!title.trim()) return setError('Escribe un título.');
    if (!(date.getTime() > Date.now())) return setError('Elige una fecha y hora futuras.');
    setError(null);
    setSaving(true);
    try {
      await rescheduleCall(call, {
        title: title.trim(),
        scheduledAt: date.toISOString(),
      });
      notify?.('Llamada actualizada.');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.');
      setSaving(false);
    }
  }

  return (
    <Modal title="Editar llamada programada" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-dark">Título</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={saving}
            aria-invalid={!!error && !title.trim()}
            className="h-11 w-full rounded-lg border border-accent bg-surface px-3 text-[15px] text-dark outline-hidden focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
          />
        </label>
        <SchedulePicker value={schedule} onChange={setSchedule} invalid={!!error} />
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-lg border border-accent bg-surface px-4 text-sm font-semibold text-dark hover:bg-light"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 min-w-32 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {saving ? <Spinner /> : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
