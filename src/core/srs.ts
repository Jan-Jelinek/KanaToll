import { DefaultScheduler, Rating } from 'ts-fsrs';

type Card = ReturnType<DefaultScheduler['newCard']>;

/** A card as we save it: extension storage can't hold Date objects. */
export type StoredCard = Omit<Card, 'dueAt' | 'lastReviewAt'> & {
  dueAt: number;
  lastReviewAt: number | null;
};

export interface Srs {
  review(card: StoredCard | undefined, correct: boolean, now: number): StoredCard;
}

export async function createSrs(): Promise<Srs> {
  // Without allowModelOverride: false, a character seen for the first time a few
  // seconds ago would not come back for days. This keeps the 1 and 10 minute steps.
  const scheduler = await DefaultScheduler({ allowModelOverride: false });
  return {
    review(stored, correct, now) {
      // The scheduler rejects reviews dated before the last one, e.g. after a clock change.
      const at = new Date(Math.max(now, stored?.lastReviewAt ?? now));
      const card: Card = stored
        ? {
            ...stored,
            dueAt: new Date(stored.dueAt),
            lastReviewAt: stored.lastReviewAt === null ? null : new Date(stored.lastReviewAt),
          }
        : scheduler.newCard({ now: at });
      const next = scheduler.review({
        card,
        now: at,
        grade: correct ? Rating.Good : Rating.Again,
      }).card;
      return {
        ...next,
        dueAt: next.dueAt.getTime(),
        lastReviewAt: next.lastReviewAt?.getTime() ?? null,
      };
    },
  };
}
