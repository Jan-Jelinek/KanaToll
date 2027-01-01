// All the rules, as pure functions. Nothing here knows about browsers, so it can be tested directly.
import {
  isCorrect,
  KANA_BY_ID,
  meaningOf,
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
  /** Missing when it was marked as seen without ever being asked. */
  srs?: StoredCard;
  /** Latest results, oldest first. */
  recent: boolean[];
  /** Marked as new again, which keeps the rest. Answering it takes this away. */
  isNew?: true;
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
  /** To what the welcome screen says about your data. Until then nothing gets locked or saved. */
  agreed: boolean;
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
  agreed: false,
  settings: DEFAULT_SETTINGS,
  day: newDay(now),
  cards: {},
  round: null,
});

/** Brings data saved by an older version up to date. */
export function restore(saved: Partial<State>, now: number): State {
  const initial = initialState(now);
  const settings = updateSettings(saved.settings ?? {});
  // The first version of the site list called the id "domain", and removing a site used to wait for
  // the next day. Anything still waiting is gone now.
  const sites = settings.sites
    .filter((site: Site & { leaving?: boolean }) => !site.leaving)
    .map((site: Site & { domain?: string }) => ({ id: site.id ?? site.domain }));
  const day = { ...initial.day, ...saved.day };
  return { ...initial, ...saved, day, settings: { ...settings, sites } };
}

/** Starts a new day if one is due, which empties the bank. */
export const rollover = (state: State, now: number): State =>
  state.day.key === dayKey(now) ? state : { ...state, day: newDay(now) };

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

/** Any selection can be saved, even an empty one, but a round needs enough to ask about. */
export const canStudy = (kana: string[]) => kana.length >= MIN_KANA;
export const hasQuestions = ({ choiceCount, typedCount }: Settings) => choiceCount + typedCount > 0;
export const canStart = (settings: Settings) => canStudy(settings.kana) && hasQuestions(settings);

/** New characters are introduced before they are asked. */
export const isNew = (id: string, cards: State['cards']) => cards[id]?.isNew ?? !cards[id];

/** Skips the introduction for these, or brings it back. */
export function markSeen(state: State, ids: string[], seen: boolean): State {
  const cards = { ...state.cards };
  for (const id of ids) {
    const { srs, recent = [] } = cards[id] ?? {};
    if (seen) cards[id] = { srs, recent };
    else if (srs) cards[id] = { srs, recent, isNew: true };
    else delete cards[id];
  }
  return { ...state, cards };
}

/** Recent misses first, then whatever is due, then a few new ones, then the soonest due. */
export function pickKana(state: State, now: number, count: number): string[] {
  const pool = state.settings.kana;
  const dueAt = (id: string) => state.cards[id]!.srs?.dueAt ?? 0;
  const seen = pool
    .filter((id) => !isNew(id, state.cards))
    .sort((a, b) => dueAt(a) - dueAt(b));
  const unseen = pool.filter((id) => isNew(id, state.cards));
  const missed = seen.filter((id) => state.cards[id]!.recent.at(-1) === false);
  const due = seen.filter((id) => !missed.includes(id) && dueAt(id) <= now);
  const later = seen.filter((id) => !missed.includes(id) && !due.includes(id));

  return [
    ...missed,
    ...due,
    ...unseen.slice(0, NEW_PER_ROUND),
    ...later,
    ...unseen.slice(NEW_PER_ROUND, MAX_NEW),
  ].slice(0, count);
}

type QuestionType = 'choice' | 'typed';

/** Which type each question of a round is. */
function typesFor({ choiceCount, typedCount, order }: Settings, rng: Rng): QuestionType[] {
  const choice = Array<QuestionType>(choiceCount).fill('choice');
  const typed = Array<QuestionType>(typedCount).fill('typed');
  switch (order) {
    case 'choiceFirst':
      return [...choice, ...typed];
    case 'typedFirst':
      return [...typed, ...choice];
    case 'random':
      return shuffle([...choice, ...typed], rng);
    case 'alternating': {
      // Starting with the bigger half keeps it going the longest. What is left over goes last.
      const [first, second] = typedCount > choiceCount ? [typed, choice] : [choice, typed];
      return first.flatMap((type, i) => [type, ...second.slice(i, i + 1)]);
    }
  }
}

interface Card {
  id: string;
  /** One time through all the characters. Cards can trade places within it. */
  lap: string[];
}

/** Deals everything once before anything comes back. */
function dealer(ids: string[], rng: Rng) {
  let lap: string[] = [];
  let left: string[] = [];
  return {
    next(): Card {
      if (left.length === 0) {
        lap = shuffle(ids, rng);
        left = [...lap];
      }
      return { id: left.pop()!, lap };
    },
    /** What the last lap didn't get to. */
    rest: (): Card[] => left.splice(0).map((id) => ({ id, lap })),
  };
}

/**
 * Trades cards, also with the spare ones, until nothing is asked twice in a row. That can't always
 * be done: with one question of each type about the same character, for example.
 */
function separate(asked: Card[], spare: Card[], rng: Rng): string[] {
  const cards = [...asked, ...spare];
  const ids = cards.map((card) => card.id);
  const clashes = () => asked.flatMap((_, i) => (ids[i] === ids[i - 1] ? [i] : []));
  const swap = (a: number, b: number) => ([ids[a], ids[b]] = [ids[b]!, ids[a]!]);
  let found = clashes();
  let best = { ids: [...ids], left: found.length };
  for (let tries = 0; best.left > 0 && tries < 1000; tries++) {
    const a = found[Math.floor(rng() * found.length)]! - Math.floor(rng() * 2);
    const mates = cards.flatMap((card, i) => (card.lap === cards[a]!.lap ? [i] : []));
    const b = mates[Math.floor(rng() * mates.length)]!;
    swap(a, b);
    const now = clashes();
    // Now and then a step back is needed to get any further.
    if (now.length > found.length && rng() > 0.1) swap(a, b);
    else found = now;
    if (found.length < best.left) best = { ids: [...ids], left: found.length };
  }
  return best.ids.slice(0, asked.length);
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
  const selected = settings.kana.filter(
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
  const { choiceCount, typedCount, sameKana } = settings;
  const count = sameKana ? Math.max(choiceCount, typedCount) : choiceCount + typedCount;
  const picked = pickKana(state, now, count);
  const types = typesFor(settings, rng);
  const choice = dealer(picked, rng);
  const typed = sameKana ? dealer(picked, rng) : choice;
  const asked = types.map((type) => (type === 'choice' ? choice : typed).next());
  const ids = separate(asked, [...choice.rest(), ...typed.rest()], rng);
  return {
    ...state,
    round: {
      id: `${now}-${Math.floor(rng() * 1e9)}`,
      questions: ids.map((id, i) =>
        types[i] === 'choice' ? { id, options: optionsFor(id, settings, rng) } : { id },
      ),
      intro: [...new Set(ids)].filter((id) => isNew(id, state.cards)),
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
export function accuracyOf(kana: string[], cards: State['cards']): number | null {
  const recent = kana.map((id) => cards[id]?.recent ?? []);
  if (recent.some((r) => r.length < 3)) return null;
  const all = recent.flat();
  return all.filter(Boolean).length / all.length;
}

/** The kana of a row that are being studied. */
export const selectedIn = (row: Row, selected: string[]) =>
  row.kana.map((k) => k.id).filter((id) => selected.includes(id));

/** The next column to add, once every one you started is at 90% or better. Words don't count. */
export function suggestRow({ kana }: Settings, cards: State['cards']): Row | null {
  const columns = ROWS.filter((row) => row.group !== 'words');
  const started = columns.filter((row) => selectedIn(row, kana).length > 0);
  if (started.length === 0) return null;
  const solid = started.every((row) => (accuracyOf(selectedIn(row, kana), cards) ?? 0) >= 0.9);
  return solid ? (columns.find((row) => !started.includes(row)) ?? null) : null;
}
