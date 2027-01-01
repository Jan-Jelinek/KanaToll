import type { Round, Summary } from './engine';
import type { Settings } from './settings';

/** Everything the pages can ask of the background script: [request, response]. */
export interface Messages {
  /** The answer on the welcome screen. Everything starts with this. */
  agree: [undefined, undefined];
  sync: [undefined, { balanceMs: number }];
  beat: [{ resume: boolean }, { balanceMs: number }];
  /** No round when there is nothing to ask. */
  startRound: [undefined, { round: Round | null }];
  answer: [
    { roundId: string; index: number; value: string },
    { stale: true } | { stale: false; correct: boolean; summary: Summary | null },
  ];
  useSkip: [undefined, { used: boolean }];
  resetBank: [undefined, undefined];
  resetSkip: [undefined, undefined];
  changeSettings: [
    Partial<
      Pick<
        Settings,
        | 'kana'
        | 'choiceCount'
        | 'typedCount'
        | 'order'
        | 'sameKana'
        | 'scoring'
        | 'dailySkip'
        | 'skipAnimations'
        | 'showAccuracy'
      >
    >,
    undefined,
  ];
  markSeen: [{ ids: string[]; seen: boolean }, undefined];
  addSite: [{ id: string }, undefined];
  removeSite: [{ id: string }, undefined];
  openSettings: [undefined, undefined];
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
