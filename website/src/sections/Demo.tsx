import { createSignal, For, onSettled, Show } from 'solid-js';
import { LockScreen } from '../demo/LockScreen';
import { reset } from '../demo/store';

/** All made up. Any resemblance to your own feed is a good reason to install this. */
const POSTS = [
  ['MoldTwt', '#4f404f', 'lets be reborn as mold'],
  ['XVXVX', '#484D61', 'so you hate pancakes???'],
  ['MaxUsage', '#e58f5a', 'claude teach me japanese in 3 days. claude make no mistakes. claude-'],
  ['JJ.P', '#8fb0ff', 'it really just doesn\'t compare to jj.photography'],
  ['An1m3', '#1A9FE8', 'in this ANIME, the HERO gets SUMMONED to another WORLD to defeat the DEMON KING 🤯🤯🤯'],
  ['vpking', '#01FF5E', 'If we don\'t do something about this soon, the costs will be astronomical.'],
  ['MaxUsage', '#e58f5a', 'you\'re ngmi if you use subagents'],
  ['XVXVX', '#484D61', 'just brewed a fresh cup of earl grey, or as I like to call it, a cup of garl'],
  ['MoldTwt', '#4f404f', 'the mold sees your great potential'],
  ['MOMO', '#D3EAF6', 'Momonga doesn\'t deserve the hate ;.;'],
  ['MOMO', '#D3EAF6', 'Notice how Momonga never got swiped by seagulls? That tells you everything you need to know.'],
  ['vpking', '#01FF5E', 'I got off the phone with a friend who works in the field. Everyone is panicking.'],
  ['JJ.P', '#8fb0ff', 'yeah the world is ending, but have you seen my photography site?'],
  ['MoldTwt', '#4f404f', 'rewrite it in mold'],
  ['MoldTwt', '#4f404f', 'the mold wants what\'s best for you'],
  ['MoldTwt', '#4f404f', 'everything will be erased by the mold'],
  ['XVXVX', '#484D61', 'why is everyone talking about mold?'],
  ['An1m3', '#1A9FE8', 'In tHiS ANIME, the PROTAGONIST is REINCANATED into another WORDL (HE IS OP!!!!) ↓↓↓'],
  ['MaxUsage', '#e58f5a', 'just vibecoded a browser extension lol. like it just one shot it. this would have taken me a month by hand.'],
  ['vpking', '#01FF5E', 'They are saying there is nothing further. That we\'re nothing more than just an example to show off a vibe coded web extension. This can\'t be good.'],
] as const;
/** Pixels per second. */
const SPEED = 48;

export function Demo() {
  const [run, setRun] = createSignal(1);
  function startOver() {
    reset();
    setRun((n) => n + 1);
  }
  return (
    <section id="try" class="scroll-mt-4 py-20 lg:py-28">
      <div class="page-width mb-10 grid gap-x-10 gap-y-4 lg:grid-cols-2 lg:items-end">
        <h2 class="text-[clamp(2rem,4vw,3rem)]">This feed is about to lock</h2>
        <p class="text-soft">
          The posts are made up, but the lock screen is the real one. A round here has 6 questions
          instead of 10. If you’d rather not, there’s a free 15-minute skip once a day.
        </p>
      </div>
      <div class="relative mx-auto h-[640px] overflow-hidden border-y border-line bg-[#12161f] sm:w-[min(1180px,100%-40px)] sm:rounded-lg sm:border-x">
        <Show when={run()} keyed>
          <Example />
        </Show>
        <button
          class="absolute bottom-4 left-4 min-h-11 rounded-md border border-line bg-night px-4 font-bold text-soft hover:text-ink"
          onClick={startOver}
        >
          Reset demo
        </button>
      </div>
    </section>
  );
}

/** One go at the demo. Resetting replaces it with a new one. */
function Example() {
  let frame!: HTMLDivElement;
  let feed!: HTMLDivElement;
  const [watching, setWatching] = createSignal(false);
  const [locked, setLocked] = createSignal(false);
  /** Until the first lock the feed scrolls by itself, so it can't catch the page's own scrolling. */
  const [drifting, setDrifting] = createSignal(true);

  onSettled(() => {
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let isVisible = false;
    let last = 0;
    let request = 0;
    let top = 0;
    function drift(time: number) {
      if (!isVisible || !drifting()) return;
      if (last) top += (Math.min(time - last, 50) / 1000) * SPEED;
      last = time;
      feed.scrollTop = top;
      request = requestAnimationFrame(drift);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry!.isIntersecting;
        last = 0;
        setWatching(isVisible);
        cancelAnimationFrame(request);
        if (isVisible && !isCalm) request = requestAnimationFrame(drift);
      },
      { threshold: 0.5 },
    );
    observer.observe(frame);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(request);
    };
  });

  function onLock(isLocked: boolean) {
    setLocked(isLocked);
    if (isLocked) setDrifting(false);
  }

  return (
    <div ref={frame} class="h-full">
      <div
        ref={feed}
        inert={locked()}
        tabindex={locked() ? undefined : 0}
        role="group"
        aria-label="Made-up feed"
        class={['h-full', drifting() ? 'overflow-hidden' : 'overflow-y-auto']}
      >
        <ul class="mx-auto max-w-xl border-x border-line">
          <For each={POSTS}>
            {([name, color, text]) => (
              <li class="flex gap-4 border-b border-line p-5">
                <span class="size-11 shrink-0 rounded-full" style={{ background: color }} />
                <div class="grow">
                  <strong>{name}</strong>
                  <p class="mt-1 text-lg">{text}</p>
                  <div class="mt-4 flex gap-10" aria-hidden="true">
                    <span class="h-2 w-10 rounded-full bg-line" />
                    <span class="h-2 w-10 rounded-full bg-line" />
                    <span class="h-2 w-10 rounded-full bg-line" />
                  </div>
                </div>
              </li>
            )}
          </For>
        </ul>
      </div>
      <LockScreen watching={watching()} onLock={onLock} />
    </div>
  );
}
