// All the rules, as pure functions. Nothing here knows about browsers, so it can be tested directly.
import { isCorrect, KANA_BY_ID, ROW_BY_ID, ROWS, romajiOf, scriptOf, type Row } from './kana';
import { DEFAULT_SETTINGS, PRESETS, type Settings } from './settings';
import type { Site } from './sites';
import type { Srs, StoredCard } from './srs';

export const ROUND_SIZE = 5;
export const MINUTE = 60_000;
/** Fewer than this and a round is the same question over and over. */
export const MIN_KANA = 3;
/** A longer silence than this means nobody was scrolling (sleep, crash), so it is free. */
const MAX_GAP = 5_000;
/** Days start at 4am, so midnight doesn't cut off a late session. */
const DAY_START_HOURS = 4;
/** How many unseen characters a round may introduce once there is something to review. */
const NEW_PER_ROUND = 2;
const RECENT = 5;

export type RoundKind = 'choice' | 'typed';
export type Rng = () => number;

export interface CardRecord {
  srs: StoredCard;
  /** Latest results, oldest first. */
  recent: boolean[];
}

export interface Question {
  id: string;
  /** Four romaji options, for multiple choice only. */
  options?: string[];
}

export interface Round {
  id: string;
  kind: RoundKind;
  questions: Question[];
  /** Characters to teach before the first question. */
  intro: string[];
  results: boolean[];
}

export interface Day {
  key: string;
  balanceMs: number;
  lastBeatAt: number;
  spentMs: number;
  earnedMs: number;
  answered: number;
  correct: number;
}

export interface State {
  settings: Settings;
  day: Day;
  cards: Record<string, CardRecord>;
  round: Round | null;
  /** In mixed mode, the characters waiting for their typed round. */
  followUp: string[] | null;
}

export interface Summary {
  kind: RoundKind;
  correct: number;
  /** What the round was worth. */
  earnedMs: number;
  /** What fit under the cap. */
  creditedMs: number;
  missed: string[];
}

export function dayKey(now: number): string {
  const d = new Date(now);
  d.setHours(d.getHours() - DAY_START_HOURS);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

const newDay = (now: number): Day => ({
  key: dayKey(now),
  balanceMs: 0,
  lastBeatAt: now,
  spentMs: 0,
  earnedMs: 0,
  answered: 0,
  correct: 0,
});

export const initialState = (now: number): State => ({
  settings: DEFAULT_SETTINGS,
  day: newDay(now),
  cards: {},
  round: null,
  followUp: null,
});

/** Brings data saved by an older version up to date. */
export function restore(saved: Partial<State>, now: number): State {
  const initial = initialState(now);
  const settings = { ...initial.settings, ...saved.settings };
  // The first version of the site list called the id "domain".
  const sites = settings.sites.map(({ domain, ...site }: Site & { domain?: string }) => ({
    ...site,
    id: site.id ?? domain,
  }));
  return { ...initial, ...saved, settings: { ...settings, sites } };
}

/** Starts a new day if one is due: the bank empties, and easier settings kick in. */
export function rollover(state: State, now: number): State {
  if (state.day.key === dayKey(now)) return state;
  const { settings } = state;
  return {
    ...state,
    day: newDay(now),
    settings: {
      ...settings,
      preset: settings.nextPreset ?? settings.preset,
      nextPreset: null,
      sites: settings.sites.filter((site) => !site.leaving),
    },
  };
}

/**
 * Called about once a second by every visible tab on a locked site. Time is charged since the last
 * beat from any tab, so two windows side by side don't cost double.
 */
export function beat(state: State, now: number, resume: boolean): State {
  const { day } = state;
  const gap = now - day.lastBeatAt;
  const spent = resume || gap < 0 || gap > MAX_GAP ? 0 : Math.min(gap, day.balanceMs);
  return {
    ...state,
    day: {
      ...day,
      lastBeatAt: now,
      balanceMs: day.balanceMs - spent,
      spentMs: day.spentMs + spent,
    },
  };
}

export function roundValue(settings: Settings, kind: RoundKind, misses: number): number {
  const preset = PRESETS[settings.preset];
  return Math.max(0, preset[kind] - preset.penalty * misses) * MINUTE;
}

export function nextKind(settings: Settings, followUp: string[] | null): RoundKind {
  if (settings.mode !== 'mixed') return settings.mode;
  return followUp ? 'typed' : 'choice';
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const kanaIn = (rows: string[]) =>
  rows.flatMap((id) => ROW_BY_ID.get(id)?.kana.map((k) => k.id) ?? []);
const selectedIds = (settings: Settings) => kanaIn(settings.rows);
export const canSelect = (rows: string[]) => kanaIn(rows).length >= MIN_KANA;

/** Recent misses first, then whatever is due, then a few new ones, then the soonest due. */
export function pickKana(state: State, now: number, rng: Rng): string[] {
  const pool = selectedIds(state.settings);
  const seen = pool
    .filter((id) => state.cards[id])
    .sort((a, b) => state.cards[a]!.srs.dueAt - state.cards[b]!.srs.dueAt);
  const unseen = pool.filter((id) => !state.cards[id]);
  const missed = seen.filter((id) => state.cards[id]!.recent.at(-1) === false);
  const due = seen.filter((id) => !missed.includes(id) && state.cards[id]!.srs.dueAt <= now);
  const later = seen.filter((id) => !missed.includes(id) && !due.includes(id));

  const picked = [
    ...missed,
    ...due,
    ...unseen.slice(0, NEW_PER_ROUND),
    ...later,
    ...unseen.slice(NEW_PER_ROUND),
  ].slice(0, ROUND_SIZE);

  // A selection smaller than a round (や ゆ よ) goes around again, never twice in a row.
  const order = shuffle(picked, rng);
  return Array.from({ length: ROUND_SIZE }, (_, i) => order[i % order.length]!);
}

function optionsFor(id: string, settings: Settings, rng: Rng): string[] {
  const answer = romajiOf(id);
  const selected = selectedIds(settings).filter((other) => scriptOf(other) === scriptOf(id));
  const everything = [...KANA_BY_ID.keys()].slice(0, 46);
  // Compare readings, not characters: じ and ぢ are both "ji", and を accepts "o" as well.
  const wrong = [...shuffle(selected, rng), ...shuffle(everything, rng)]
    .map(romajiOf)
    .filter((romaji, i, all) => !isCorrect(id, romaji) && all.indexOf(romaji) === i)
    .slice(0, 3);
  return shuffle([answer, ...wrong], rng);
}

/** Returns the round in progress if there is one, so reloading can't dodge a bad start. */
export function startRound(state: State, now: number, rng: Rng): State {
  if (state.round) return state;
  const kind = nextKind(state.settings, state.followUp);
  const ids =
    state.settings.mode === 'mixed' && state.followUp
      ? shuffle(state.followUp, rng)
      : pickKana(state, now, rng);
  return {
    ...state,
    round: {
      id: `${now}-${Math.floor(rng() * 1e9)}`,
      kind,
      questions: ids.map((id) =>
        kind === 'choice' ? { id, options: optionsFor(id, state.settings, rng) } : { id },
      ),
      intro: [...new Set(ids)].filter((id) => !state.cards[id]),
      results: [],
    },
  };
}

export function finishIntro(state: State): State {
  return state.round ? { ...state, round: { ...state.round, intro: [] } } : state;
}

export function answer(
  state: State,
  value: string,
  now: number,
  srs: Srs,
): { state: State; correct: boolean; summary: Summary | null } {
  const round = state.round!;
  const { id } = round.questions[round.results.length]!;
  const correct = isCorrect(id, value);
  const results = [...round.results, correct];
  const card = state.cards[id];

  let next: State = {
    ...state,
    round: { ...round, results },
    cards: {
      ...state.cards,
      [id]: {
        srs: srs.review(card?.srs, correct, now),
        recent: [...(card?.recent ?? []), correct].slice(-RECENT),
      },
    },
    day: {
      ...state.day,
      answered: state.day.answered + 1,
      correct: state.day.correct + (correct ? 1 : 0),
    },
  };
  if (results.length < round.questions.length) return { state: next, correct, summary: null };

  const misses = results.filter((ok) => !ok).length;
  const earnedMs = roundValue(state.settings, round.kind, misses);
  const room = Math.max(0, PRESETS[state.settings.preset].cap * MINUTE - state.day.balanceMs);
  const creditedMs = Math.min(earnedMs, room);
  const ids = round.questions.map((q) => q.id);
  next = {
    ...next,
    round: null,
    followUp: state.settings.mode === 'mixed' && round.kind === 'choice' ? ids : null,
    day: {
      ...next.day,
      balanceMs: next.day.balanceMs + creditedMs,
      earnedMs: next.day.earnedMs + creditedMs,
    },
  };
  return {
    state: next,
    correct,
    summary: {
      kind: round.kind,
      correct: results.length - misses,
      earnedMs,
      creditedMs,
      missed: [...new Set(ids.filter((_, i) => !results[i]))],
    },
  };
}

/** Changing what or how you study drops anything that was queued under the old choice. */
export function changeStudy(state: State, patch: Partial<Pick<Settings, 'rows' | 'mode'>>): State {
  const settings = { ...state.settings, ...patch };
  if (!canSelect(settings.rows)) return state;
  const pool = new Set(selectedIds(settings));
  const keep = settings.mode === 'mixed' && state.followUp?.every((id) => pool.has(id));
  return { ...state, settings, followUp: keep ? state.followUp : null };
}

/** Share of recent answers that were right, or null until every character has 3 answers. */
export function rowAccuracy(row: Row, cards: State['cards']): number | null {
  const recent = row.kana.map((k) => cards[k.id]?.recent ?? []);
  if (recent.some((r) => r.length < 3)) return null;
  const all = recent.flat();
  return all.filter(Boolean).length / all.length;
}

/** The next row to add, once every selected one is at 90% or better. */
export function suggestRow(settings: Settings, cards: State['cards']): Row | null {
  const solid = settings.rows.every((id) => {
    const row = ROW_BY_ID.get(id);
    return row !== undefined && (rowAccuracy(row, cards) ?? 0) >= 0.9;
  });
  return solid ? (ROWS.find((row) => !settings.rows.includes(row.id)) ?? null) : null;
}
