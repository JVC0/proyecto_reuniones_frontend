import { localDayKey } from './meetingFilters';

/** Horario en el que se pueden programar llamadas: de 9:00 a 17:00, ambas incluidas. */
const FIRST_HOUR = 9;
const LAST_HOUR = 17;

const pad = (n: number) => String(n).padStart(2, '0');

/** Cada cuarto de hora del horario, en formato de 24 horas. */
export const TIMES = Array.from({ length: (LAST_HOUR - FIRST_HOUR) * 4 + 1 }, (_, i) => {
  const minutes = FIRST_HOUR * 60 + i * 15;
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
});

export const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** El primer día al que todavía le queda alguna hora libre. */
export function firstDay(now = new Date()): string {
  const d = new Date(now);
  if (timeOf(d) >= TIMES[TIMES.length - 1]) d.setDate(d.getDate() + 1);
  return localDayKey(d);
}

/** La próxima hora en punto dentro del horario, como punto de partida al programar. */
export function nextSlot(now = new Date()): { day: string; time: string } {
  const d = new Date(now);
  d.setHours(d.getHours() + 1, 0, 0, 0);
  if (d.getHours() > LAST_HOUR) d.setDate(d.getDate() + 1);
  const hour = d.getHours() < FIRST_HOUR || d.getHours() > LAST_HOUR ? FIRST_HOUR : d.getHours();
  return { day: localDayKey(d), time: `${pad(hour)}:00` };
}
