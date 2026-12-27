import { MINUTE } from '@/core/engine';
import { romajiOf, ROWS, type Row, type Script } from '@/core/kana';

export const minutes = (ms: number) => `${Math.round(ms / MINUTE)} min`;

/** "14 min" while there is plenty, "0:42" for the last minute. Rounds up so it never shows 0 early. */
export function timeLeft(ms: number): string {
  if (ms > MINUTE) return `${Math.ceil(ms / MINUTE)} min`;
  const seconds = Math.ceil(ms / 1000);
  return seconds === 60 ? '1:00' : `0:${String(seconds).padStart(2, '0')}`;
}

/** "10/104", the characters picked out of all there are. */
export function selectedCount(script: Script, selected: string[]): string {
  const rows = ROWS.filter((row) => row.script === script);
  const size = (list: Row[]) => list.reduce((sum, row) => sum + row.kana.length, 0);
  return `${size(rows.filter((row) => selected.includes(row.id)))}/${size(rows)}`;
}

/** "Vowels", "K", "Sh", "Final n" */
export function rowName(row: Row): string {
  const first = romajiOf(row.kana[0]!.id);
  if (first === 'a') return 'Vowels';
  if (first === 'n') return 'Final n';
  return first[0]!.toUpperCase() + first.slice(1, -1);
}
