import { PING } from '@/core/messages';
import { matchesFor, unusedOrigins, type Site } from '@/core/sites';

const ID = 'lock';
const FILE = '/content-scripts/lock.js';

/** Runs the lock screen on exactly these sites, including tabs that are already open. */
export async function runLockOn(sites: Site[]) {
  const matches = [...new Set(sites.flatMap((site) => matchesFor(site.id)))];
  const [current] = await browser.scripting.getRegisteredContentScripts({ ids: [ID] });
  if (matches.length === 0) {
    if (current) await browser.scripting.unregisterContentScripts({ ids: [ID] });
    return;
  }
  const script = { id: ID, js: [FILE], matches, runAt: 'document_start' as const };
  if (current) await browser.scripting.updateContentScripts([script]);
  else await browser.scripting.registerContentScripts([script]);

  // Never wait for this. A tab is only done starting once we've answered its first message,
  // and we answer messages one at a time, so waiting here would freeze everything.
  for (const { id } of await browser.tabs.query({ url: matches })) {
    if (id !== undefined) void startInTab(id);
  }
}

async function startInTab(tabId: number) {
  const running = await browser.tabs.sendMessage(tabId, { type: PING }).catch(() => false);
  if (running) return;
  // Fails on error pages and sites we have no access to, which is fine to skip.
  await browser.scripting.executeScript({ target: { tabId }, files: [FILE] }).catch(() => {});
}

/** Gives back access to sites that are no longer on the list. */
export async function dropAccess(before: Site[], after: Site[]) {
  for (const origin of unusedOrigins(before, after)) {
    // Twitter access is built in, and browsers refuse to remove that.
    await browser.permissions.remove({ origins: [origin] }).catch(() => {});
  }
}
