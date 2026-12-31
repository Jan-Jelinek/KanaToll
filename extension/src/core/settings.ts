import { ROW_BY_ID } from './kana';
import type { Site } from './sites';

/** All in whole minutes. */
export interface Scoring {
  choiceRight: number;
  choiceWrong: number;
  typedRight: number;
  typedWrong: number;
  /** The most you can have banked. */
  cap: number;
}

export const PRESETS: Record<'casual' | 'regular' | 'hard', Scoring> = {
  casual: { choiceRight: 3, choiceWrong: 2, typedRight: 4, typedWrong: 1, cap: 90 },
  regular: { choiceRight: 2, choiceWrong: 3, typedRight: 3, typedWrong: 2, cap: 60 },
  hard: { choiceRight: 1, choiceWrong: 4, typedRight: 2, typedWrong: 3, cap: 30 },
};

export const MAX_QUESTIONS = 20;
export const MAX_POINTS = 60;
export const MAX_CAP = 600;

export type QuestionOrder = 'choiceFirst' | 'typedFirst' | 'alternating' | 'random';

export interface Settings {
  /** The characters and words to study, in teaching order. */
  kana: string[];
  /** Questions per round. */
  choiceCount: number;
  typedCount: number;
  order: QuestionOrder;
  /** Typed questions ask the same characters as multiple choice, instead of picking their own. */
  sameKana: boolean;
  scoring: Scoring;
  /** Where scrolling costs time. */
  sites: Site[];
  /** Offer the free skip once a day. */
  dailySkip: boolean;
  /** No circle after a right answer, and no blast for the free skip. */
  skipAnimations: boolean;
  /** Show how well you know each column in the settings. */
  showAccuracy: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  kana: [...'あいうえおかきくけこ'],
  choiceCount: 5,
  typedCount: 5,
  order: 'choiceFirst',
  sameKana: true,
  scoring: PRESETS.regular,
  sites: [{ id: 'x.com' }],
  dailySkip: true,
  skipAnimations: false,
  showAccuracy: false,
};

/** What earlier versions saved: whole columns, modes, presets, and numbers that had to wait a day. */
export interface OldSettings {
  rows?: string[];
  mode?: 'choice' | 'typed' | 'mixed';
  preset?: 'chill' | 'normal' | 'brutal';
  nextPreset?: 'chill' | 'normal' | 'brutal' | null;
  nextScoring?: Partial<Scoring>;
}

const OLD_PRESETS = { chill: PRESETS.casual, normal: PRESETS.regular, brutal: PRESETS.hard };

/** Brings saved settings up to date. Anything that was still waiting applies now. */
export function updateSettings(saved: Partial<Settings> & OldSettings): Settings {
  const { rows, mode, preset, nextPreset, nextScoring, ...current } = saved;
  const oldPreset = nextPreset ?? preset;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...(rows && { kana: rows.flatMap((id) => ROW_BY_ID.get(id)?.kana.map((k) => k.id) ?? []) }),
    ...(mode && { choiceCount: mode === 'typed' ? 0 : 5, typedCount: mode === 'choice' ? 0 : 5 }),
    ...(oldPreset && { scoring: OLD_PRESETS[oldPreset] }),
    ...current,
  };
  return { ...settings, scoring: { ...settings.scoring, ...nextScoring } };
}
