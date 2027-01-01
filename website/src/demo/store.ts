// Stands in for the extension's background script, so its real lock screen can run on this page.
// vite.config.ts points the lock screen's messages here. Nothing is saved.
import { createSignal } from 'solid-js';
import * as engine from '@/core/engine';
import type { Request, send as sendToExtension } from '@/core/messages';
import type { Srs } from '@/core/srs';
import type { Saved } from '@/ui/saved';

/** Enough to see the clock run out. */
const HEAD_START = 9_000;

function fresh(settings?: engine.State['settings']): engine.State {
  const initial = engine.initialState(Date.now());
  return {
    ...initial,
    settings: settings ?? { ...initial.settings, choiceCount: 3, typedCount: 3 },
    day: { ...initial.day, balanceMs: HEAD_START },
  };
}

let state = fresh();
const [current, setCurrent] = createSignal(state);

/** Starts over, but keeps the toll rates and characters picked elsewhere on the page. */
export function reset() {
  state = fresh(state.settings);
  setCurrent(state);
}

export const saved: Saved = {
  agreed: () => true,
  settings: () => current().settings,
  day: () => current().day,
  cards: () => current().cards,
};

/** Good enough for one visit: missed characters come back right away, the others later. */
const srs: Srs = {
  review: (card, correct, at) => ({ ...card!, dueAt: at + (correct ? 10 : 0) * engine.MINUTE }),
};

function handle(request: Request) {
  const now = Date.now();
  switch (request.type) {
    case 'beat':
      state = engine.beat(state, now, request.data.resume);
      break;
    case 'startRound':
      state = engine.startRound(state, now, Math.random);
      return { round: state.round };
    case 'answer': {
      const { roundId, index, value } = request.data;
      if (state.round?.id !== roundId || state.round.results.length !== index) return { stale: true };
      const { correct, summary, ...result } = engine.answer(state, value, now, srs);
      state = result.state;
      return { stale: false, correct, summary };
    }
    case 'useSkip': {
      const used = engine.canSkip(state);
      state = engine.useSkip(state);
      return { used };
    }
    case 'changeSettings':
      state = { ...state, settings: { ...state.settings, ...request.data } };
      break;
    case 'openSettings':
      document.getElementById('settings')!.scrollIntoView();
      break;
  }
  return { balanceMs: state.day.balanceMs };
}

export const send = (async (type: Request['type'], data: unknown) => {
  const response = handle({ type, data } as Request);
  setCurrent(state);
  return response;
}) as typeof sendToExtension;
