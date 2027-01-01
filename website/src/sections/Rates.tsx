import { For } from 'solid-js';
import { perfectRound, SKIP_MINUTES } from '@/core/engine';
import { DEFAULT_SETTINGS, PRESETS } from '@/core/settings';
import { minutes } from '@/ui/format';
import { saved, send } from '../demo/store';

const NAMES = [
  ['casual', 'Casual'],
  ['regular', 'Regular'],
  ['hard', 'Hard'],
] as const;

export function Rates() {
  const scoring = () => saved.settings().scoring;
  const rows = () =>
    [
      ['Multiple choice', scoring().choiceRight, scoring().choiceWrong],
      ['Typed', scoring().typedRight, scoring().typedWrong],
    ] as const;
  return (
    <section class="page-width grid items-center gap-x-20 gap-y-14 py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:py-28">
      <div class="mx-6 lg:mx-7">
        <svg class="roof" viewBox="0 0 700 74" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="slate" x2="0" y2="1">
              <stop stop-color="#a5998c" />
              <stop offset="1" stop-color="#645952" />
            </linearGradient>
          </defs>
          <path fill="#241f1e" d="M22 54H678V74H22z" />
          <path fill="url(#slate)" d="M62 12Q350 20 638 12 656 42 700 56 350 72 0 56 44 42 62 12" />
          <path fill="none" stroke="#baa88f" stroke-width="3" d="M2 56Q350 72 698 56" />
          <path fill="#29282a" d="M56 2Q350 10 644 2V14Q350 22 56 14z" />
        </svg>
        <div class="board">
          <h2 class="text-center text-[clamp(2rem,4vw,2.75rem)]">Toll rates</h2>
          <div class="mt-6 grid grid-cols-3 border-2 border-brand" role="group" aria-label="Difficulty">
            <For each={NAMES}>
              {([id, name]) => (
                <button
                  class={[
                    'min-h-11 font-bold not-first:border-l-2 not-first:border-brand',
                    scoring() === PRESETS[id] ? 'bg-brand text-[#f0d9b8]' : 'hover:bg-brand/15',
                  ]}
                  aria-pressed={scoring() === PRESETS[id] ? 'true' : 'false'}
                  onClick={() => send('changeSettings', { scoring: PRESETS[id] })}
                >
                  {name}
                </button>
              )}
            </For>
          </div>
          <table class="mt-6 w-full text-lg tabular-nums">
            <thead class="text-left text-base">
              <tr>
                <th class="py-2 font-bold">In minutes</th>
                <th class="py-2 text-right font-bold">Right</th>
                <th class="py-2 text-right font-bold">Wrong</th>
              </tr>
            </thead>
            <tbody>
              <For each={rows()} keyed={false}>
                {(row) => (
                  <tr class="border-t-2 border-brand/40">
                    <td class="py-3">{row()[0]}</td>
                    <td class="py-3 text-right font-sign text-2xl">+{row()[1]}</td>
                    <td class="py-3 text-right font-sign text-2xl text-[#8c1d0c]">−{row()[2]}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <p class="mt-2 border-t-2 border-brand/40 pt-4">
            A perfect round of 10 earns{' '}
            <strong>{minutes(perfectRound({ ...DEFAULT_SETTINGS, scoring: scoring() }))}</strong>. You
            can bank up to <strong>{scoring().cap} min</strong>.
          </p>
        </div>
      </div>
      <div class="space-y-5 text-soft">
        <h2 class="text-[clamp(1.8rem,3.4vw,2.5rem)] text-ink">Guessing is expensive</h2>
        <p>
          A wrong multiple-choice answer costs more than a wrong typed one, because it’s so easy to
          guess. A bad round can earn you nothing, but it never takes minutes you already had.
        </p>
        <p>
          You can change every number, how many questions a round has and what order they come in.
          Pick a difficulty here and the lock screen above uses it too.
        </p>
        <p>
          Unused minutes are gone at 4 in the morning. The free {SKIP_MINUTES}-minute skip comes back
          then as well.
        </p>
      </div>
    </section>
  );
}
