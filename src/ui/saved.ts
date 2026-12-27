import { createSignal, type Accessor } from 'solid-js';
import { initialState, type State } from '@/core/engine';

export type Saved = { [K in keyof State]: Accessor<State[K]> };

/** Live, read-only signals for the saved data. Changes go through send(). */
export async function loadSaved(): Promise<Saved> {
  const initial = initialState(Date.now());
  const keys = Object.keys(initial) as (keyof State)[];
  const stored = await browser.storage.local.get<Partial<State>>(keys);

  const signal = <K extends keyof State>(key: K): Accessor<State[K]> => {
    const [value, setValue] = createSignal<State[K]>(() => stored[key] ?? initial[key]);
    browser.storage.local.onChanged.addListener((changes) => {
      if (key in changes) setValue(() => (changes[key]!.newValue ?? initial[key]) as State[K]);
    });
    return value;
  };
  return {
    settings: signal('settings'),
    day: signal('day'),
    cards: signal('cards'),
    round: signal('round'),
    followUp: signal('followUp'),
  };
}
