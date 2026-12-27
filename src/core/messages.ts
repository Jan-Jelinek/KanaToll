import type { Round, Summary } from './engine';
import type { Mode, PresetId } from './settings';

/** Everything the pages can ask of the background script: [request, response]. */
export interface Messages {
  sync: [undefined, { balanceMs: number }];
  beat: [{ resume: boolean }, { balanceMs: number }];
  startRound: [undefined, { round: Round }];
  finishIntro: [undefined, undefined];
  answer: [
    { roundId: string; index: number; value: string },
    { stale: true } | { stale: false; correct: boolean; summary: Summary | null },
  ];
  setRows: [{ rows: string[] }, undefined];
  setMode: [{ mode: Mode }, undefined];
  setPreset: [{ preset: PresetId }, undefined];
  addSite: [{ id: string }, undefined];
  removeSite: [{ id: string }, undefined];
}

export type MessageType = keyof Messages;
export type Request = { [K in MessageType]: { type: K; data: Messages[K][0] } }[MessageType];

/** Sent the other way, to a tab on a locked site. */
export const OPEN_QUIZ = 'openQuiz';
export const PING = 'ping';

export function send<K extends MessageType>(
  type: K,
  ...[data]: Messages[K][0] extends undefined ? [] : [Messages[K][0]]
): Promise<Messages[K][1]> {
  return browser.runtime.sendMessage({ type, data });
}
