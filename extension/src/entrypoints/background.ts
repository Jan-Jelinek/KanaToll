import { dropAccess, runLockOn } from '@/background/lock-script';
import * as engine from '@/core/engine';
import type { Request } from '@/core/messages';
import { addSite, removeSite, type Site } from '@/core/sites';
import { createSrs } from '@/core/srs';

/** The only place that changes saved data, one request at a time, so tabs can't race each other. */
export default defineBackground(() => {
  const ready = Promise.all([load(), createSrs()]).then(([state, srs]) => ({ state, srs }));
  // Browsers forget registered scripts when the extension updates, so check on every start.
  let queue: Promise<unknown> = ready
    .then(({ state }) => runLockOn(sitesToLock(state)))
    .catch((error) => console.error('Kana Toll:', error));

  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    const { state } = await ready;
    // The settings page is the welcome screen until you agree.
    const isOurs = reason === 'install' || reason === 'update';
    if (isOurs && !state.agreed) await browser.runtime.openOptionsPage();
  });

  async function handle(request: Request) {
    const context = await ready;
    const now = Date.now();
    const before = context.state;
    let state = engine.rollover(before, now);
    let response: unknown;

    switch (request.type) {
      case 'sync':
        break;
      case 'agree':
        state = { ...state, agreed: true };
        break;
      case 'beat':
        state = engine.beat(state, now, request.data.resume);
        break;
      case 'startRound':
        state = engine.startRound(state, now, Math.random);
        response = { round: state.round };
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
      case 'useSkip':
        response = { used: engine.canSkip(state) };
        state = engine.useSkip(state);
        break;
      case 'resetBank':
        state = engine.resetBank(state);
        break;
      case 'resetSkip':
        state = engine.resetSkip(state);
        break;
      case 'openSettings':
        // The lock screen runs inside the website, which isn't allowed to do this itself.
        await browser.runtime.openOptionsPage();
        break;
      case 'changeSettings':
        state = { ...state, settings: { ...state.settings, ...request.data } };
        break;
      case 'markSeen':
        state = engine.markSeen(state, request.data.ids, request.data.seen);
        break;
      case 'addSite':
      case 'removeSite': {
        const { id } = request.data;
        const { sites } = state.settings;
        const next = request.type === 'addSite' ? addSite(sites, id) : removeSite(sites, id);
        state = { ...state, settings: { ...state.settings, sites: next } };
        break;
      }
    }

    if (state.agreed) await save(before, state);
    context.state = state;
    if (sitesToLock(state) !== sitesToLock(before)) {
      await runLockOn(sitesToLock(state));
      await dropAccess(before.settings.sites, state.settings.sites);
    }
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

const NONE: Site[] = [];
const sitesToLock = ({ agreed, settings }: engine.State) => (agreed ? settings.sites : NONE);

async function load(): Promise<engine.State> {
  const now = Date.now();
  const keys = Object.keys(engine.initialState(now)) as (keyof engine.State)[];
  return engine.restore(await browser.storage.local.get<Partial<engine.State>>(keys), now);
}

async function save(before: engine.State, after: engine.State) {
  const keys = Object.keys(after) as (keyof engine.State)[];
  const changed = keys.filter((key) => after[key] !== before[key]);
  if (changed.length === 0) return;
  await browser.storage.local.set(Object.fromEntries(changed.map((key) => [key, after[key]])));
}
