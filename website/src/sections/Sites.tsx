import { For } from 'solid-js';
import { PRESET_SITES } from '@/core/sites';

export function Sites() {
  return (
    <section class="page-width grid items-center gap-x-20 gap-y-12 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-28">
      <div class="space-y-5 text-soft">
        <h2 class="text-[clamp(1.8rem,3.4vw,2.5rem)] text-ink">Put a gate where you lose time</h2>
        <p>
          X is on the list from the start. The others take one click, and you can type in the address of
          any other site.
        </p>
        <p>YouTube Shorts can be locked on its own, so regular videos stay open.</p>
        <p>
          All locked sites share the same minutes. Your progress stays in your browser: there’s no
          account, and nothing gets sent anywhere.
        </p>
      </div>
      <ul class="plates">
        <For each={PRESET_SITES}>{({ name }) => <li>{name}</li>}</For>
        <li class="blank">Any other site</li>
      </ul>
    </section>
  );
}
