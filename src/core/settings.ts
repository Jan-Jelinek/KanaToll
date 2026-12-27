import type { Site } from './sites';

export type Mode = 'choice' | 'typed' | 'mixed';
export type PresetId = 'chill' | 'normal' | 'brutal';

export interface Preset {
  label: string;
  /** Minutes for a perfect round of each type. */
  choice: number;
  typed: number;
  /** Minutes lost per miss. */
  penalty: number;
  /** The most minutes you can have saved up. */
  cap: number;
}

export const PRESETS: Record<PresetId, Preset> = {
  chill: { label: 'Chill', choice: 15, typed: 20, penalty: 5, cap: 90 },
  normal: { label: 'Normal', choice: 10, typed: 15, penalty: 5, cap: 60 },
  brutal: { label: 'Brutal', choice: 5, typed: 10, penalty: 5, cap: 30 },
};
/** Easiest first. */
export const PRESET_ORDER: PresetId[] = ['chill', 'normal', 'brutal'];

export interface Settings {
  rows: string[];
  mode: Mode;
  preset: PresetId;
  /** An easier preset waiting for the next day to start. */
  nextPreset: PresetId | null;
  /** Where scrolling costs time. */
  sites: Site[];
}

export const DEFAULT_SETTINGS: Settings = {
  rows: ['hiragana-a-basic', 'hiragana-ka-basic'],
  mode: 'mixed',
  preset: 'normal',
  nextPreset: null,
  sites: [{ id: 'x.com', addedOn: '', leaving: false }],
};

/** Harder applies now. Easier waits until tomorrow, unless nothing has been answered yet. */
export function choosePreset(settings: Settings, preset: PresetId, fresh: boolean): Settings {
  const easier = PRESET_ORDER.indexOf(preset) < PRESET_ORDER.indexOf(settings.preset);
  return easier && !fresh
    ? { ...settings, nextPreset: preset }
    : { ...settings, preset, nextPreset: null };
}
