import { MINUTE } from '@/core/engine';
import { romajiOf, ROWS, type Group, type Row, type Script } from '@/core/kana';

export const minutes = (ms: number) => `${Math.round(ms / MINUTE)} min`;

/** "14 min" while there is plenty, "0:42" for the last minute. Rounds up so it never shows 0 early. */
export function timeLeft(ms: number): string {
  if (ms > MINUTE) return `${Math.ceil(ms / MINUTE)} min`;
  return clock(ms);
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** "0:00", "14:05", "1:15:00". Rounds up so it never shows 0 early. */
export function clock(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h > 0 ? `${h}:${twoDigits(m)}:${twoDigits(s)}` : `${m}:${twoDigits(s)}`;
}

/** "45m", "2h 00m" */
export function hours(ms: number): string {
  const total = Math.round(ms / MINUTE);
  return total < 60 ? `${total}m` : `${Math.floor(total / 60)}h ${twoDigits(total % 60)}m`;
}

/** "10 / 104", the characters picked out of all there are. Or give a group to count only that. */
export function selectedCount(script: Script | 'both', selected: string[], group?: Group): string {
  const kana = ROWS.filter(
    (row) =>
      (script === 'both' || row.script === script) &&
      (group ? row.group === group : row.group !== 'words'),
  ).flatMap((row) => row.kana);
  return `${kana.filter(({ id }) => selected.includes(id)).length} / ${kana.length}`;
}

/** "Vowels", "K", "Sh", "Final n" */
export function rowName(row: Row): string {
  const first = romajiOf(row.kana[0]!.id);
  if (first === 'a') return 'Vowels';
  if (first === 'n') return 'Final n';
  return first[0]!.toUpperCase() + first.slice(1, -1);
}
