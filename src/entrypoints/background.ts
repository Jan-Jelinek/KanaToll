import * as engine from '@/core/engine';
import type { Request } from '@/core/messages';
import { choosePreset } from '@/core/settings';
import { createSrs } from '@/core/srs';

/** The only place that changes saved data, one request at a time, so tabs can't race each other. */
export default defineBackground(() => {
  const ready = Promise.all([load(), createSrs()]).then(([state, srs]) => ({ state, srs }));
  let queue: Promise<unknown> = ready;

  async function handle(request: Request) {
    const context = await ready;
    const now = Date.now();
    const before = context.state;
    let state = engine.rollover(before, now);
    let response: unknown;

    switch (request.type) {
      case 'sync':
        break;
      case 'beat':
        state = engine.beat(state, now, request.data.resume);
        break;
      case 'startRound':
        state = engine.startRound(state, now, Math.random);
        response = { round: state.round };
        break;
      case 'finishIntro':
        state = engine.finishIntro(state);
        break;
      case 'answer': {
        const { roundId, index, value } = request.data;
        // Another tab may have answered this one already.
        if (state.round?.id !== roundId || state.round.results.length !== index) {
          response = { stale: true };
          break;
        }
        const result = engine.answer(state, value, now, context.srs);
        state = result.state;
        response = { stale: false, correct: result.correct, summary: result.summary };
        break;
      }
      case 'setRows':
      case 'setMode':
        state = engine.changeStudy(state, request.data);
        break;
      case 'setPreset': {
        const fresh = Object.keys(state.cards).length === 0;
        state = { ...state, settings: choosePreset(state.settings, request.data.preset, fresh) };
        break;
      }
    }

    await save(before, state);
    context.state = state;
    return response ?? { balanceMs: state.day.balanceMs };
  }

  browser.runtime.onMessage.addListener((request: Request, _sender, sendResponse) => {
    const result = queue.then(() => handle(request));
    queue = result.catch(() => {});
    result.then(sendResponse, (error) => {
      console.error('Kana Toll:', request.type, error);
      sendResponse(undefined);
    });
    return true; // Keeps the channel open for the async response.
  });
});

async function load(): Promise<engine.State> {
  const initial = engine.initialState(Date.now());
  const saved = await browser.storage.local.get(Object.keys(initial));
  return { ...initial, ...saved };
}

async function save(before: engine.State, after: engine.State) {
  const keys = Object.keys(after) as (keyof engine.State)[];
  const changed = keys.filter((key) => after[key] !== before[key]);
  if (changed.length === 0) return;
  await browser.storage.local.set(Object.fromEntries(changed.map((key) => [key, after[key]])));
}
