import { beforeAll, describe, expect, it } from 'vitest';
import * as E from '../src/core/engine';
import { isCorrect, KANA_BY_ID, ROWS, romajiOf } from '../src/core/kana';
import { choosePreset, DEFAULT_SETTINGS } from '../src/core/settings';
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
    const count = (s: string) => ROWS.filter((r) => r.script === s).flatMap((r) => r.kana).length;
    expect([count('hiragana'), count('katakana')]).toEqual([104, 104]);
    expect(KANA_BY_ID.size).toBe(208);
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
    const { state, summary } = play(fresh({ mode: 'typed' }), misses);
    expect(summary.earnedMs).toBe(minutes * MIN);
    expect(state.day.balanceMs).toBe(minutes * MIN);
  });
  it.each([[0, 10], [1, 5], [2, 0], [4, 0]])('choice, %i missed: %i min', (misses, minutes) => {
    expect(play(fresh({ mode: 'choice' }), misses).summary.earnedMs).toBe(minutes * MIN);
  });
  it('gives an hour for 20 correct typed answers, then stops at the cap', () => {
    let state = fresh({ mode: 'typed' });
    for (let i = 0; i < 4; i++) state = play(state, 0, NOON + i * MIN, i).state;
    expect(state.day.balanceMs).toBe(60 * MIN);
    const extra = play(state, 0, NOON + 5 * MIN);
    expect(extra.summary).toMatchObject({ earnedMs: 15 * MIN, creditedMs: 0 });
    expect(extra.state.day.balanceMs).toBe(60 * MIN);
  });
  it('never takes away saved time, even when over a lowered cap', () => {
    const state = fresh({ mode: 'typed', preset: 'brutal' });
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
  it('makes easier presets wait, but not harder ones', () => {
    const normal = DEFAULT_SETTINGS;
    expect(choosePreset(normal, 'brutal', false)).toMatchObject({ preset: 'brutal', nextPreset: null });
    expect(choosePreset(normal, 'chill', true)).toMatchObject({ preset: 'chill', nextPreset: null });
    const waiting = choosePreset(normal, 'chill', false);
    expect(waiting).toMatchObject({ preset: 'normal', nextPreset: 'chill' });
    expect(choosePreset(waiting, 'normal', false).nextPreset).toBeNull();
    const tomorrow = E.rollover({ ...fresh(), settings: waiting }, NOON + 24 * 60 * MIN);
    expect(tomorrow.settings).toMatchObject({ preset: 'chill', nextPreset: null });
  });
});

describe('rounds', () => {
  it('teaches unseen characters first and only a few at a time after that', () => {
    const first = play(fresh({ mode: 'typed' }), 0);
    expect(first.round.intro).toHaveLength(5);
    const second = E.startRound(first.state, NOON + MIN, seeded(2)).round!;
    expect(second.intro).toHaveLength(2);
  });
  it('brings misses back in the next round', () => {
    const first = play(fresh({ mode: 'typed' }), 2);
    const second = E.startRound(first.state, NOON + 10_000, seeded(3)).round!;
    expect(second.questions.map((q) => q.id)).toEqual(expect.arrayContaining(first.summary.missed));
  });
  it('resumes instead of restarting', () => {
    let state = E.startRound(fresh(), NOON, seeded(1));
    state = E.answer(state, 'nope', NOON, srs).state;
    expect(E.startRound(state, NOON + MIN, seeded(9)).round).toBe(state.round);
  });
  it('pairs a choice round with a typed round on the same characters', () => {
    const first = play(fresh({ mode: 'mixed' }), 1);
    const second = play(first.state, 0);
    const ids = (r: E.Round) => r.questions.map((q) => q.id).sort();
    expect([first.round.kind, second.round.kind]).toEqual(['choice', 'typed']);
    expect(ids(second.round)).toEqual(ids(first.round));
    expect(second.state.day.balanceMs).toBe(20 * MIN);
    expect(E.startRound(second.state, NOON, seeded(1)).round!.kind).toBe('choice');
  });
  it('always offers four different readings, one of them right', () => {
    for (const row of ROWS) {
      for (let seed = 0; seed < 5; seed++) {
        // Small columns can't be studied alone, so pair them with the vowels.
        const rows = E.canSelect([row.id]) ? [row.id] : [row.id, 'hiragana-a-basic'];
        const { round } = E.startRound(fresh({ mode: 'choice', rows }), NOON, seeded(seed));
        round!.questions.forEach((q, i) => {
          expect(new Set(q.options).size).toBe(4);
          expect(q.options!.filter((o) => isCorrect(q.id, o))).toHaveLength(1);
          expect(q.id).not.toBe(round!.questions[i + 1]?.id);
        });
      }
    }
  });
  it('drops a queued typed round when its characters are deselected', () => {
    const { state } = play(fresh({ mode: 'mixed' }), 0);
    expect(E.changeStudy(state, { rows: ['katakana-a-basic'] }).followUp).toBeNull();
    expect(E.changeStudy(state, { rows: [...state.settings.rows, 'katakana-a-basic'] }).followUp).not.toBeNull();
  });
  it('refuses a selection too small to make a real round', () => {
    const state = fresh();
    expect(E.changeStudy(state, { rows: [] })).toBe(state);
    expect(E.changeStudy(state, { rows: ['hiragana-n-basic'] })).toBe(state);
    expect(E.changeStudy(state, { rows: ['hiragana-wa-basic'] })).toBe(state);
    const both = ['hiragana-wa-basic', 'hiragana-n-basic'];
    expect(E.changeStudy(state, { rows: both }).settings.rows).toEqual(both);
  });
  it('suggests the next row once everything selected is solid', () => {
    let state = fresh({ mode: 'typed', rows: ['hiragana-a-basic'] });
    for (let i = 0; i < 2; i++) state = play(state, 0, NOON + i * MIN).state;
    expect(E.suggestRow(state.settings, state.cards)).toBeNull();
    state = play(state, 0, NOON + 3 * MIN).state;
    expect(E.suggestRow(state.settings, state.cards)?.id).toBe('hiragana-ka-basic');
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
