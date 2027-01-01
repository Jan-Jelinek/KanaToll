import { createSignal, onSettled, Show } from 'solid-js';
import { Portal } from '@solidjs/web';
import { MINUTE } from '@/core/engine';
import { SkipBlast } from '@/entrypoints/lock.content/SkipBlast';
import styles from '@/entrypoints/lock.content/style.css?inline';
import { timeLeft } from '@/ui/format';
import { Quiz } from '@/ui/Quiz';
import theme from '@/ui/theme.css?inline';
import { saved, send } from './store';

/** Keeps the lock screen inside the demo, and out of the way while you scroll. */
const HERE = `
  :host { position: absolute; inset: 0; contain: strict; pointer-events: none; color-scheme: dark; }
  .overlay, .timer { pointer-events: auto; }
`;

/** The extension's own lock screen and timer, with its own styles, on top of the made-up feed. */
export function LockScreen(props: { watching: boolean; onLock: (locked: boolean) => void }) {
  let host!: HTMLDivElement;
  const container = document.createElement('div');
  let isLocked = false;
  let isSpending = false;
  let hasPlayed = false;
  const [locked, setLocked] = createSignal(false);
  const [skipping, setSkipping] = createSignal(false);

  function change(to: boolean) {
    isLocked = to;
    isSpending = false;
    setLocked(to);
    setSkipping(false);
    props.onLock(to);
  }

  /** The lock screen takes the focus. That's rude when you were only reading the page. */
  function lockQuietly() {
    const before = document.activeElement;
    change(true);
    setTimeout(() => {
      if (hasPlayed) return;
      (host.shadowRoot!.activeElement as HTMLElement | null)?.blur();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    });
  }

  async function tick() {
    if (!props.watching || document.hidden || isLocked) {
      isSpending = false;
      return;
    }
    const { balanceMs } = await send('beat', { resume: !isSpending });
    isSpending = true;
    if (balanceMs <= 0 && !isLocked) lockQuietly();
  }

  async function finishSkip() {
    await send('useSkip');
    change(false);
  }

  function attach(element: HTMLDivElement) {
    host = element;
    const style = document.createElement('style');
    style.textContent = theme + styles + HERE;
    host.attachShadow({ mode: 'open' }).append(style, container);
    const played = () => (hasPlayed = true);
    container.addEventListener('pointerdown', played);
    container.addEventListener('keydown', played);
  }

  onSettled(() => {
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  });

  const balance = () => saved.day().balanceMs;
  return (
    <div ref={attach}>
      <Portal mount={container}>
        <Show when={locked()} fallback={<Timer balanceMs={balance()} onOpen={() => change(true)} />}>
          <div
            class={['overlay', { skipping: skipping() }]}
            role="region"
            aria-label="Kana Toll lock screen"
          >
            <Quiz
              saved={saved}
              onBusy={() => {}}
              onSkip={() => setSkipping(true)}
              onClose={() => change(false)}
            />
            <Show when={skipping()}>
              <SkipBlast onDone={finishSkip} />
            </Show>
          </div>
        </Show>
      </Portal>
    </div>
  );
}

function Timer(props: { balanceMs: number; onOpen: () => void }) {
  const low = () => props.balanceMs <= MINUTE;
  return (
    <Show when={props.balanceMs > 0}>
      <button class={['timer', { low: low() }]} title="Add more time" onClick={() => props.onOpen()}>
        {timeLeft(props.balanceMs)}
        <Show when={low()}>
          <span>Add time</span>
        </Show>
      </button>
    </Show>
  );
}
