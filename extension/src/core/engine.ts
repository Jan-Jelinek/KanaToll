// All the rules, as pure functions. Nothing here knows about browsers, so it can be tested directly.
import {
  isCorrect,
  KANA_BY_ID,
  meaningOf,
  ROW_BY_ID,
  ROWS,
  romajiOf,
  scriptOf,
  type Row,
} from './kana';
import { DEFAULT_SETTINGS, updateSettings, type Scoring, type Settings } from './settings';
import type { Site } from './sites';
import type { Srs, StoredCard } from './srs';

export const MINUTE = 60_000;
/** Fewer than this and a round is the same question over and over. */
export const MIN_KANA = 3;
/** The free skip, once a day. */
export const SKIP_MINUTES = 15;
/** A longer silence than this means nobody was scrolling (sleep, crash), so it is free. */
const MAX_GAP = 5_000;
/** Days start at 4am, so midnight doesn't cut off a late session. */
const DAY_START_HOURS = 4;
/** How many unseen characters a round may introduce once there is something to review. */
const NEW_PER_ROUND = 2;
/** And when there isn't, however long the round is. */
const MAX_NEW = 5;
const RECENT = 5;

export type Rng = () => number;

export interface CardRecord {
  srs: StoredCard;
  /** Latest results, oldest first. */
  recent: boolean[];
}

export interface Question {
  id: string;
  /** For multiple choice only: four readings, or four meanings for a word. */
  options?: string[];
}

export interface Round {
  id: string;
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
  skipUsed: boolean;
}

export interface State {
  settings: Settings;
  day: Day;
  cards: Record<string, CardRecord>;
  /** Only saved because browsers can shut the background script down between two answers. */
  round: Round | null;
}

export interface Summary {
  correct: number;
  total: number;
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
  skipUsed: false,
});

export const initialState = (now: number): State => ({
  settings: DEFAULT_SETTINGS,
  day: newDay(now),
  cards: {},
  round: null,
});

/** Brings data saved by an older version up to date. */
export function restore(saved: Partial<State>, now: number): State {
  const initial = initialState(now);
  const settings = updateSettings(saved.settings ?? {});
  // The first version of the site list called the id "domain".
  const sites = settings.sites.map(({ domain, ...site }: Site & { domain?: string }) => ({
    ...site,
    id: site.id ?? domain,
  }));
  const day = { ...initial.day, ...saved.day };
  return { ...initial, ...saved, day, settings: { ...settings, sites } };
}

/** Starts a new day if one is due: the bank empties, and removed sites leave the list. */
export function rollover(state: State, now: number): State {
  if (state.day.key === dayKey(now)) return state;
  const { settings } = state;
  return {
    ...state,
    day: newDay(now),
    settings: { ...settings, sites: settings.sites.filter((site) => !site.leaving) },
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

/** What a round is worth. Misses can bring it down to nothing, but never cost saved time. */
export function roundValue(
  { choiceRight, choiceWrong, typedRight, typedWrong }: Scoring,
  answers: { typed: boolean; correct: boolean }[],
): number {
  const points = answers.map(({ typed, correct }) =>
    correct ? (typed ? typedRight : choiceRight) : -(typed ? typedWrong : choiceWrong),
  );
  return Math.max(0, points.reduce((sum, value) => sum + value, 0)) * MINUTE;
}

/** The most a round can earn right now. */
export const perfectRound = ({ scoring, choiceCount, typedCount }: Settings) =>
  Math.min(
    scoring.cap,
    choiceCount * scoring.choiceRight + typedCount * scoring.typedRight,
  ) * MINUTE;

/** Only offered when all of it fits under the cap, so it never goes partly to waste. */
export const canSkip = ({ day, settings }: Pick<State, 'day' | 'settings'>) =>
  settings.dailySkip &&
  !day.skipUsed &&
  day.balanceMs + SKIP_MINUTES * MINUTE <= settings.scoring.cap * MINUTE;

export function useSkip(state: State): State {
  if (!canSkip(state)) return state;
  const { day } = state;
  return {
    ...state,
    day: { ...day, skipUsed: true, balanceMs: day.balanceMs + SKIP_MINUTES * MINUTE },
  };
}

export const resetBank = (state: State): State => ({
  ...state,
  day: { ...state.day, balanceMs: 0 },
});

export const resetSkip = (state: State): State => ({
  ...state,
  day: { ...state.day, skipUsed: false },
});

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
/** Any selection can be saved, even an empty one, but a round needs enough to ask about. */
export const canStudy = (rows: string[]) => kanaIn(rows).length >= MIN_KANA;
export const hasQuestions = ({ choiceCount, typedCount }: Settings) => choiceCount + typedCount > 0;
export const canStart = (settings: Settings) => canStudy(settings.rows) && hasQuestions(settings);

/** Recent misses first, then whatever is due, then a few new ones, then the soonest due. */
export function pickKana(state: State, now: number, count: number): string[] {
  const pool = selectedIds(state.settings);
  const seen = pool
    .filter((id) => state.cards[id])
    .sort((a, b) => state.cards[a]!.srs.dueAt - state.cards[b]!.srs.dueAt);
  const unseen = pool.filter((id) => !state.cards[id]);
  const missed = seen.filter((id) => state.cards[id]!.recent.at(-1) === false);
  const due = seen.filter((id) => !missed.includes(id) && state.cards[id]!.srs.dueAt <= now);
  const later = seen.filter((id) => !missed.includes(id) && !due.includes(id));

  return [
    ...missed,
    ...due,
    ...unseen.slice(0, NEW_PER_ROUND),
    ...later,
    ...unseen.slice(NEW_PER_ROUND, MAX_NEW),
  ].slice(0, count);
}

/** Asks everything once before anything comes back, and never the same one twice in a row. */
function spread(ids: string[], count: number, previous: string | undefined, rng: Rng): string[] {
  const out: string[] = [];
  while (out.length < count) {
    const lap = shuffle(ids, rng);
    if (lap[0] === (out.at(-1) ?? previous)) lap.push(lap.shift()!);
    out.push(...lap);
  }
  return out.slice(0, count);
}

/** Multiple choice asks what a word means. Everything else asks how you read it. */
export const asksMeaning = ({ id, options }: Question) =>
  options !== undefined && meaningOf(id) !== undefined;
export const answerTo = (question: Question) =>
  asksMeaning(question) ? meaningOf(question.id)! : romajiOf(question.id);
export const isRight = (question: Question, value: string) =>
  asksMeaning(question) ? value === answerTo(question) : isCorrect(question.id, value);

function optionsFor(id: string, settings: Settings, rng: Rng): string[] {
  const meaning = meaningOf(id);
  if (meaning) {
    // Only from the same list: "bread" would stand out between "yes", "this" and "always".
    const others = ROWS.filter((row) => row.script === scriptOf(id) && row.group === 'words')
      .flatMap((row) => row.kana.map((word) => word.meaning!))
      .filter((other) => other !== meaning);
    const wrong = shuffle(others, rng).slice(0, 3);
    return shuffle([meaning, ...wrong], rng);
  }
  const answer = romajiOf(id);
  const selected = selectedIds(settings).filter(
    (other) => scriptOf(other) === scriptOf(id) && !meaningOf(other),
  );
  const everything = [...KANA_BY_ID.keys()].slice(0, 46);
  // Compare readings, not characters: じ and ぢ are both "ji", and を accepts "o" as well.
  const wrong = [...shuffle(selected, rng), ...shuffle(everything, rng)]
    .map(romajiOf)
    .filter((romaji, i, all) => !isCorrect(id, romaji) && all.indexOf(romaji) === i)
    .slice(0, 3);
  return shuffle([answer, ...wrong], rng);
}

/** Always starts from the beginning. A round that was left halfway is gone. */
export function startRound(state: State, now: number, rng: Rng): State {
  const { settings } = state;
  if (!canStart(settings)) return { ...state, round: null };
  const { choiceCount, typedCount } = settings;
  // Both halves draw on the same characters: recognize them first, then recall them.
  const picked = pickKana(state, now, Math.max(choiceCount, typedCount));
  const choice = spread(picked, choiceCount, undefined, rng);
  const typed = spread(picked, typedCount, choice.at(-1), rng);
  return {
    ...state,
    round: {
      id: `${now}-${Math.floor(rng() * 1e9)}`,
      questions: [
        ...choice.map((id) => ({ id, options: optionsFor(id, settings, rng) })),
        ...typed.map((id) => ({ id })),
      ],
      intro: [...new Set([...choice, ...typed])].filter((id) => !state.cards[id]),
      results: [],
    },
  };
}

export function answer(
  state: State,
  value: string,
  now: number,
  srs: Srs,
): { state: State; correct: boolean; summary: Summary | null } {
  const round = state.round!;
  const question = round.questions[round.results.length]!;
  const { id } = question;
  const correct = isRight(question, value);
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

  const { scoring } = state.settings;
  const earnedMs = roundValue(
    scoring,
    round.questions.map((q, i) => ({ typed: !q.options, correct: results[i]! })),
  );
  const room = Math.max(0, scoring.cap * MINUTE - state.day.balanceMs);
  const creditedMs = Math.min(earnedMs, room);
  next = {
    ...next,
    round: null,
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
      correct: results.filter(Boolean).length,
      total: results.length,
      earnedMs,
      creditedMs,
      missed: [...new Set(round.questions.filter((_, i) => !results[i]).map((q) => q.id))],
    },
  };
}

/** Share of recent answers that were right, or null until every character has 3 answers. */
export function rowAccuracy(row: Row, cards: State['cards']): number | null {
  const recent = row.kana.map((k) => cards[k.id]?.recent ?? []);
  if (recent.some((r) => r.length < 3)) return null;
  const all = recent.flat();
  return all.filter(Boolean).length / all.length;
}

/** The next column to add, once every selected one is at 90% or better. Words don't count. */
export function suggestRow(settings: Settings, cards: State['cards']): Row | null {
  const columns = ROWS.filter((row) => row.group !== 'words');
  const selected = columns.filter((row) => settings.rows.includes(row.id));
  if (selected.length === 0) return null;
  const solid = selected.every((row) => (rowAccuracy(row, cards) ?? 0) >= 0.9);
  return solid ? (columns.find((row) => !selected.includes(row)) ?? null) : null;
}
