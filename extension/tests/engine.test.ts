import { beforeAll, describe, expect, it } from 'vitest';
import * as E from '../src/core/engine';
import { isCorrect, KANA_BY_ID, ROWS, romajiOf } from '../src/core/kana';
import { DEFAULT_SETTINGS, PRESETS } from '../src/core/settings';
import { createSrs, type Srs } from '../src/core/srs';

const NOON = new Date(2026, 11, 26, 12).getTime();
const MIN = E.MINUTE;
let srs: Srs;
beforeAll(async () => void (srs = await createSrs()));

/** Small seeded generator, so failures repeat. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const TYPED = { choiceCount: 0, typedCount: 5 };
const CHOICE = { choiceCount: 5, typedCount: 0 };
const fresh = (patch: Partial<typeof DEFAULT_SETTINGS> = {}): E.State => {
  const state = E.initialState(NOON);
  return { ...state, settings: { ...state.settings, ...patch } };
};
function play(state: E.State, misses: number, now = NOON, seed = 1) {
  state = E.startRound(state, now, seeded(seed));
  const round = state.round!;
  let summary: E.Summary | null = null;
  round.questions.forEach((q, i) => {
    const out = E.answer(state, i < misses ? 'nope' : romajiOf(q.id), now + i * 1000, srs);
    state = out.state;
    summary = out.summary;
  });
  return { state, summary: summary!, round };
}

describe('kana', () => {
  it('has the full set in both scripts', () => {
    const count = (s: string) => ROWS.filter((r) => r.script === s && r.group !== 'words').flatMap((r) => r.kana).length;
    expect([count('hiragana'), count('katakana')]).toEqual([104, 104]);
    expect(KANA_BY_ID.size).toBe(208 + 50);
    expect(new Set(ROWS.map((r) => r.id)).size).toBe(ROWS.length);
    expect([romajiOf('ア'), romajiOf('ン'), romajiOf('シャ'), romajiOf('ヲ')]).toEqual(['a', 'n', 'sha', 'wo']);
  });
  it('accepts common spellings and Japanese keyboard input', () => {
    for (const ok of ['shi', 'si', ' SHI ', 'し', 'ｓｈｉ']) expect(isCorrect('シ', ok), ok).toBe(true);
    for (const bad of ['', 'chi', 'tsu', 'つ', 's']) expect(isCorrect('シ', bad), bad).toBe(false);
    expect(isCorrect('ぢ', 'じ')).toBe(true);
  });
});

describe('earning time', () => {
  it.each([[0, 15], [1, 10], [2, 5], [3, 0], [5, 0]])('typed, %i missed: %i min', (misses, minutes) => {
    const { state, summary } = play(fresh(TYPED), misses);
    expect(summary.earnedMs).toBe(minutes * MIN);
    expect(state.day.balanceMs).toBe(minutes * MIN);
  });
  it.each([[0, 10], [1, 5], [2, 0], [4, 0]])('choice, %i missed: %i min', (misses, minutes) => {
    expect(play(fresh(CHOICE), misses).summary.earnedMs).toBe(minutes * MIN);
  });
  it('scores each question by its own type', () => {
    const scoring = { choiceRight: 4, choiceWrong: 1, typedRight: 7, typedWrong: 2, cap: 600 };
    const state = fresh({ choiceCount: 2, typedCount: 3, scoring });
    expect(E.perfectRound(state.settings)).toBe(29 * MIN);
    expect(E.perfectRound({ ...state.settings, scoring: { ...scoring, cap: 20 } })).toBe(20 * MIN);
    // Misses the first choice question, then the first typed one too.
    expect(play(state, 0).summary).toMatchObject({ correct: 5, total: 5, earnedMs: 29 * MIN });
    expect(play(state, 1).summary.earnedMs).toBe(24 * MIN);
    expect(play(state, 3).summary).toMatchObject({ correct: 2, earnedMs: 10 * MIN });
  });
  it('gives an hour for 20 correct typed answers, then stops at the cap', () => {
    let state = fresh(TYPED);
    for (let i = 0; i < 4; i++) state = play(state, 0, NOON + i * MIN, i).state;
    expect(state.day.balanceMs).toBe(60 * MIN);
    const extra = play(state, 0, NOON + 5 * MIN);
    expect(extra.summary).toMatchObject({ earnedMs: 15 * MIN, creditedMs: 0 });
    expect(extra.state.day.balanceMs).toBe(60 * MIN);
  });
  it('never takes away saved time, even when over a lowered cap', () => {
    const state = fresh({ ...TYPED, scoring: PRESETS.hard });
    state.day.balanceMs = 60 * MIN;
    expect(play(state, 5).state.day.balanceMs).toBe(60 * MIN);
    expect(play(state, 0).state.day.balanceMs).toBe(60 * MIN);
  });
});

describe('spending time', () => {
  const withTime = () => ({ ...fresh(), day: { ...fresh().day, balanceMs: 10_000 } });
  it('charges once for two tabs side by side', () => {
    let state = withTime();
    for (let t = 500; t <= 4000; t += 500) state = E.beat(state, NOON + t, false);
    expect(state.day.balanceMs).toBe(6000);
    expect(state.day.spentMs).toBe(4000);
  });
  it('is free after a pause, a long gap or a clock change', () => {
    const state = withTime();
    expect(E.beat(state, NOON + 1000, true).day.balanceMs).toBe(10_000);
    expect(E.beat(state, NOON + 3_600_000, false).day.balanceMs).toBe(10_000);
    expect(E.beat(state, NOON - 1000, false).day.balanceMs).toBe(10_000);
  });
  it('stops at zero', () => {
    const state = withTime();
    state.day.balanceMs = 300;
    expect(E.beat(state, NOON + 1000, false).day.balanceMs).toBe(0);
  });
});

describe('days', () => {
  const late = new Date(2026, 11, 26, 23, 30).getTime();
  it('keeps time past midnight and resets at 4am', () => {
    const state = E.rollover({ ...fresh(), day: { ...fresh().day, balanceMs: 5 * MIN } }, late);
    expect(E.rollover(state, late + 60 * MIN).day.balanceMs).toBe(5 * MIN);
    expect(E.rollover(state, late + 5 * 60 * MIN).day.balanceMs).toBe(0);
  });
});

describe('settings saved by an older version', () => {
  const restore = (settings: object) =>
    E.restore({ settings: { rows: ['hiragana-a-basic'], ...settings } as never }, NOON);
  it('turns modes and presets into numbers', () => {
    const { settings } = restore({ mode: 'typed', preset: 'brutal', nextPreset: null });
    expect(settings).toMatchObject({ ...TYPED, scoring: PRESETS.hard });
    expect(settings).not.toHaveProperty('mode');
    expect(restore({ mode: 'choice' }).settings).toMatchObject(CHOICE);
    expect(restore({ mode: 'mixed' }).settings).toMatchObject({ choiceCount: 5, typedCount: 5 });
  });
  it('applies anything that was still waiting for the next day', () => {
    expect(restore({ preset: 'brutal', nextPreset: 'chill' }).settings.scoring).toEqual(PRESETS.casual);
    const { settings } = restore({ scoring: PRESETS.regular, nextScoring: { typedRight: 15 } });
    expect(settings.scoring).toEqual({ ...PRESETS.regular, typedRight: 15 });
    expect(settings).not.toHaveProperty('nextScoring');
  });
  it('leaves current settings alone', () => {
    const { settings } = fresh({ ...TYPED, scoring: PRESETS.hard, dailySkip: false });
    expect(E.restore({ settings }, NOON).settings).toEqual(settings);
  });
  it('turns the daily skip on', () => {
    expect(restore({}).settings.dailySkip).toBe(true);
  });
});

describe('the free skip', () => {
  it('gives 15 minutes once a day', () => {
    const skipped = E.useSkip(fresh());
    expect(skipped.day).toMatchObject({ balanceMs: 15 * MIN, skipUsed: true, earnedMs: 0 });
    expect(E.useSkip(skipped)).toBe(skipped);
    const tomorrow = E.rollover(skipped, NOON + 24 * 60 * MIN);
    expect(tomorrow.day.balanceMs).toBe(0);
    expect(E.canSkip(tomorrow)).toBe(true);
  });
  it('waits until all of it fits under the cap', () => {
    const state = fresh({ scoring: PRESETS.hard });
    state.day.balanceMs = 15 * MIN;
    expect(E.canSkip(state)).toBe(true);
    state.day.balanceMs += 1;
    expect(E.canSkip(state)).toBe(false);
    expect(E.useSkip(state)).toBe(state);
  });
  it('can be turned off', () => {
    const state = fresh({ dailySkip: false });
    expect(E.canSkip(state)).toBe(false);
    expect(E.useSkip(state)).toBe(state);
  });
  it('can be reset, without touching the time it gave', () => {
    const again = E.resetSkip(E.useSkip(fresh()));
    expect(again.day).toMatchObject({ balanceMs: 15 * MIN, skipUsed: false });
    expect(E.useSkip(again).day.balanceMs).toBe(30 * MIN);
  });
  it('stays used when the banked time is reset', () => {
    expect(E.resetBank(E.useSkip(fresh())).day).toMatchObject({ balanceMs: 0, skipUsed: true });
  });
  it('keeps animations on for settings saved before they could be turned off', () => {
    const { skipAnimations, ...settings } = fresh().settings;
    expect(E.restore({ settings: settings as never }, NOON).settings.skipAnimations).toBe(false);
  });
  it('is available to data saved before it existed', () => {
    const { skipUsed, ...day } = fresh().day;
    expect(E.restore({ day: day as never }, NOON).day.skipUsed).toBe(false);
  });
});

describe('rounds', () => {
  it('teaches unseen characters first and only a few at a time after that', () => {
    const first = play(fresh(TYPED), 0);
    expect(first.round.intro).toHaveLength(5);
    const second = E.startRound(first.state, NOON + MIN, seeded(2)).round!;
    expect(second.intro).toHaveLength(2);
  });
  it('brings misses back in the next round', () => {
    const first = play(fresh(TYPED), 2);
    const second = E.startRound(first.state, NOON + 10_000, seeded(3)).round!;
    expect(second.questions.map((q) => q.id)).toEqual(expect.arrayContaining(first.summary.missed));
  });
  it('starts over after a round was left halfway, but remembers the miss', () => {
    let state = E.startRound(fresh(TYPED), NOON, seeded(1));
    const missed = state.round!.questions[0]!.id;
    state = E.answer(state, 'nope', NOON, srs).state;
    const { round, day } = E.startRound(state, NOON + MIN, seeded(9));
    expect(round!.id).not.toBe(state.round!.id);
    expect(round!.results).toEqual([]);
    expect(round!.questions.map((q) => q.id)).toContain(missed);
    expect(day.balanceMs).toBe(0);
  });
  it('asks multiple choice first, then types the same characters', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { questions, intro } = E.startRound(fresh(), NOON, seeded(seed)).round!;
      const ids = questions.map((q) => q.id);
      expect(questions.map((q) => q.options !== undefined)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => i < 5));
      expect(ids.slice(5).sort()).toEqual(ids.slice(0, 5).sort());
      expect(ids[4]).not.toBe(ids[5]);
      expect(intro).toHaveLength(5);
    }
  });
  it.each([[1, 0], [0, 1], [3, 5], [5, 2], [20, 20]])('handles %i multiple choice and %i typed', (choiceCount, typedCount) => {
    for (const rows of [['hiragana-ya-basic'], DEFAULT_SETTINGS.rows]) {
      for (let seed = 0; seed < 20; seed++) {
        const { questions, intro } = E.startRound(fresh({ choiceCount, typedCount, rows }), NOON, seeded(seed)).round!;
        expect(questions.filter((q) => q.options)).toHaveLength(choiceCount);
        expect(questions).toHaveLength(choiceCount + typedCount);
        expect(intro.length).toBeLessThanOrEqual(5);
        questions.forEach((q, i) => expect(q.id).not.toBe(questions[i + 1]?.id));
      }
    }
  });
  it('needs at least one question', () => {
    const none = fresh({ choiceCount: 0, typedCount: 0 });
    expect(E.canStart(none.settings)).toBe(false);
    expect(E.startRound(none, NOON, seeded(1)).round).toBeNull();
  });
  it('always offers four different readings, one of them right', () => {
    for (const row of ROWS) {
      for (let seed = 0; seed < 5; seed++) {
        // Small columns can't be studied alone, so pair them with the vowels.
        const rows = E.canStudy([row.id]) ? [row.id] : [row.id, 'hiragana-a-basic'];
        const { round } = E.startRound(fresh({ ...CHOICE, rows }), NOON, seeded(seed));
        round!.questions.forEach((q, i) => {
          expect(new Set(q.options).size).toBe(4);
          expect(q.options!.filter((o) => E.isRight(q, o))).toHaveLength(1);
          expect(q.id).not.toBe(round!.questions[i + 1]?.id);
        });
      }
    }
  });
  it('only starts a round when there is enough to ask', () => {
    const roundWith = (rows: string[]) => E.startRound(fresh({ ...TYPED, rows }), NOON, seeded(1)).round;
    expect(roundWith([])).toBeNull();
    expect(roundWith(['hiragana-n-basic'])).toBeNull();
    expect(roundWith(['hiragana-wa-basic'])).toBeNull();
    expect(roundWith(['hiragana-wa-basic', 'hiragana-n-basic'])?.questions).toHaveLength(5);
  });
  it('suggests nothing when nothing is selected', () => {
    expect(E.suggestRow({ ...fresh().settings, rows: [] }, {})).toBeNull();
  });
  it('suggests the next row once everything selected is solid', () => {
    let state = fresh({ ...TYPED, rows: ['hiragana-a-basic'] });
    for (let i = 0; i < 2; i++) state = play(state, 0, NOON + i * MIN).state;
    expect(E.suggestRow(state.settings, state.cards)).toBeNull();
    state = play(state, 0, NOON + 3 * MIN).state;
    expect(E.suggestRow(state.settings, state.cards)?.id).toBe('hiragana-ka-basic');
  });
});

describe('words', () => {
  const WORDS = ['hiragana-words'];
  const wordsIn = (id: string) => ROWS.find((row) => row.id === id)!.kana;
  it.each([
    ['hiragana-words', /^[ぁ-ん]+$/],
    ['katakana-words', /^[ァ-ンー]+$/],
  ])('%s has 25, each with its own meaning', (id, letters) => {
    const words = wordsIn(id);
    expect(words).toHaveLength(25);
    expect(new Set(words.map((w) => w.id)).size).toBe(25);
    expect(new Set(words.map((w) => w.meaning)).size).toBe(25);
    expect(words.every((w) => letters.test(w.id) && w.romaji[0] && w.meaning)).toBe(true);
  });
  it.each(['hiragana-words', 'katakana-words'])('%s: multiple choice asks the meaning, typing the reading', (id) => {
    const words = wordsIn(id);
    for (let seed = 0; seed < 30; seed++) {
      // With both lists on, the options still come from the word's own list.
      const all = fresh({ rows: ['hiragana-words', 'katakana-words'] });
      const other = Object.fromEntries(ROWS.filter((r) => r.group === 'words' && r.id !== id).flatMap((r) => r.kana)
        .map((k) => [k.id, { srs: srs.review(undefined, true, NOON), recent: [true] }]));
      const questions = E.startRound({ ...all, cards: other }, NOON, seeded(seed)).round!.questions.filter((q) => words.some((w) => w.id === q.id));
      expect(questions.length).toBeGreaterThan(0);
      const meanings = words.map((w) => w.meaning);
      for (const q of questions) {
        const word = words.find((w) => w.id === q.id)!;
        expect(E.answerTo(q)).toBe(q.options ? word.meaning : word.romaji[0]);
        expect(q.options?.every((o) => meanings.includes(o)) ?? true).toBe(true);
        expect(E.isRight(q, word.romaji[0]!)).toBe(!q.options);
        expect(E.isRight(q, word.meaning!)).toBe(q.options !== undefined);
      }
    }
  });
  it('accepts common spellings and Japanese keyboard input', () => {
    expect(isCorrect('ありがとう', 'Arigato')).toBe(true);
    expect(isCorrect('ごめんなさい', 'gomen nasai')).toBe(true);
    expect(isCorrect('はい', 'はい')).toBe(true);
    expect(isCorrect('どう', 'do')).toBe(false);
    expect(isCorrect('パン', 'ぱん')).toBe(true);
    expect(isCorrect('パン', 'ばん')).toBe(false);
  });
  it('accepts every way to write a long vowel', () => {
    for (const ok of ['koohii', 'kohi', 'ko-hi-', 'koohi', 'こーひー', 'コーヒー']) expect(isCorrect('コーヒー', ok), ok).toBe(true);
    for (const bad of ['', 'kahii', 'kohe', 'coffee', 'ko', 'koohiii']) expect(isCorrect('コーヒー', bad), bad).toBe(false);
    for (const ok of ['paatii', 'pati', 'pa-ti-']) expect(isCorrect('パーティー', ok), ok).toBe(true);
    // Only where there is a long vowel to shorten.
    expect(isCorrect('いいえ', 'ie')).toBe(false);
    expect(isCorrect('カップ', 'kapu')).toBe(false);
  });
  it('never turns up as an option for a single character', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { round } = E.startRound(fresh({ ...CHOICE, rows: ['hiragana-ya-basic', ...WORDS] }), NOON, seeded(seed));
      for (const q of round!.questions.filter((q) => q.id.length === 1)) {
        expect(q.options!.every((o) => o.length <= 3)).toBe(true);
      }
    }
  });
  it('is left out of the suggestions, and does not hold them up', () => {
    let state = fresh({ ...TYPED, rows: ['hiragana-a-basic'] });
    for (let i = 0; i < 3; i++) state = play(state, 0, NOON + i * MIN).state;
    const rows = ROWS.filter((r) => r.script === 'hiragana' && r.group !== 'words').map((r) => r.id);
    expect(E.suggestRow({ ...state.settings, rows: ['hiragana-a-basic', ...WORDS] }, state.cards)?.id).toBe('hiragana-ka-basic');
    expect(E.suggestRow({ ...state.settings, rows: WORDS }, state.cards)).toBeNull();
    const solid = Object.fromEntries([...KANA_BY_ID.keys()].map((id) => [id, { srs: state.cards['あ']!.srs, recent: [true, true, true] }]));
    expect(E.suggestRow({ ...state.settings, rows }, solid)?.id).toBe('katakana-a-basic');
  });
});

describe('spaced repetition', () => {
  it('starts with minutes, grows to days, and survives being saved', () => {
    let card = srs.review(undefined, true, NOON);
    expect(card.dueAt - NOON).toBe(10 * MIN);
    const gaps = [0, 0, 0].map(() => {
      card = JSON.parse(JSON.stringify(card));
      const now = card.dueAt;
      card = srs.review(card, true, now);
      return card.dueAt - now;
    });
    expect(gaps[0]).toBeGreaterThan(12 * 60 * MIN);
    expect(gaps[2]).toBeGreaterThan(gaps[0]!);
    expect(srs.review(card, false, card.dueAt).dueAt - card.dueAt).toBeLessThan(60 * MIN);
  });
});
