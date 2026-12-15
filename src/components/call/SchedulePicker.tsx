import { useEffect, useId, useRef } from 'react';
import DayPicker from '../DayPicker';
import { localDayKey } from '../../lib/meetingFilters';
import { firstDay, timeOf, TIMES } from '../../lib/schedule';

export interface Schedule {
  day: string;
  time: string;
}

const longDay = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/** Calendario y horas en un mismo panel, para programar una llamada. */
export default function SchedulePicker({
  value,
  onChange,
  invalid,
}: {
  value: Schedule;
  onChange: (value: Schedule) => void;
  invalid?: boolean;
}) {
  const name = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const today = localDayKey(new Date());
  const now = new Date();
  const nowTime = timeOf(now);

  // Al abrirse: el panel entero a la vista y la hora elegida en mitad de la lista.
  useEffect(() => {
    const list = listRef.current;
    const checked = list?.querySelector<HTMLElement>('input:checked')?.parentElement;
    if (list && checked) {
      list.scrollTop = checked.offsetTop - (list.clientHeight - checked.clientHeight) / 2;
    }
    rootRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const date = longDay.format(new Date(`${value.day}T00:00`));

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden rounded-xl border bg-surface ${invalid ? 'border-red-700' : 'border-accent'}`}
    >
      <div className="flex flex-col min-[480px]:flex-row">
        <DayPicker
          inline
          required
          minDay={firstDay(now)}
          className="min-w-0 flex-1"
          value={value.day}
          onChange={(day) => onChange({ ...value, day })}
        />

        <div className="relative shrink-0 border-t border-accent min-[480px]:w-28 min-[480px]:border-l min-[480px]:border-t-0">
          <div
            ref={listRef}
            role="radiogroup"
            aria-label="Hora"
            className="relative grid h-36 grid-cols-4 content-start gap-1 overflow-y-auto p-2 min-[480px]:absolute min-[480px]:inset-0 min-[480px]:h-auto min-[480px]:grid-cols-1"
          >
            {TIMES.map((time) => (
              <label key={time} className="block">
                <input
                  type="radio"
                  name={name}
                  value={time}
                  checked={time === value.time}
                  disabled={value.day === today && time <= nowTime}
                  onChange={() => onChange({ ...value, time })}
                  className="peer sr-only"
                />
                <span className="flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm font-medium tabular-nums text-dark transition hover:bg-light peer-checked:bg-primary peer-checked:font-bold peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary peer-disabled:cursor-default peer-disabled:opacity-35">
                  {time}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <p aria-live="polite" className="border-t border-accent bg-light px-4 py-2.5 text-center text-sm text-dark">
        <span className="font-semibold first-letter:uppercase">{date}</span> a las{' '}
        <span className="font-semibold tabular-nums">{value.time}</span>
      </p>
    </div>
  );
}
