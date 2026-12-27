import '@/ui/theme.css';
import './style.css';
import { createSignal, Show } from 'solid-js';
import { render } from '@solidjs/web';
import { MINUTE } from '@/core/engine';
import { OPEN_QUIZ, send } from '@/core/messages';
import { timeLeft } from '@/ui/format';
import { Quiz } from '@/ui/Quiz';
import { loadSaved } from '@/ui/saved';

/** Time to finish a half-written post after the clock hits zero. */
const DRAFT_GRACE = 2 * MINUTE;
/** Signing in, including "Sign in with X" for other sites, is never locked. */
const EXEMPT_PATH = /^\/(login|logout|account|oauth|i\/flow|i\/oauth2)(\/|$)/;
const SCROLL_KEYS = [' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

export default defineContentScript({
  matches: [
    '*://x.com/*',
    '*://www.x.com/*',
    '*://mobile.x.com/*',
    '*://twitter.com/*',
    '*://www.twitter.com/*',
    '*://mobile.twitter.com/*',
  ],
  runAt: 'document_start',
  cssInjectionMode: 'ui',

  async main(ctx) {
    // Plain variables drive the logic. The signals mirror them for the UI.
    let isLocked = false;
    let isBusy = false;
    let wasSpending = false;
    let graceEndsAt: number | null = null;
    let host: HTMLElement | undefined;
    const [locked, setLocked] = createSignal(false);
    const [exempt, setExempt] = createSignal(EXEMPT_PATH.test(location.pathname));
    const [finishing, setFinishing] = createSignal(false);

    const isExempt = () => EXEMPT_PATH.test(location.pathname);
    const isBlocking = () => isLocked && !isExempt();

    // Registered before anything async, so these run ahead of Twitter's own listeners.
    guardPage(ctx, isBlocking, () => host);

    const saved = await loadSaved();

    function lock() {
      isLocked = true;
      graceEndsAt = null;
      setFinishing(false);
      setLocked(true);
      if (isExempt()) return;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
      document.querySelectorAll<HTMLMediaElement>('video, audio').forEach((el) => el.pause());
    }

    function unlock() {
      isLocked = false;
      isBusy = false;
      setLocked(false);
    }

    /** Lets a half-written post finish, for a limited time. */
    function waitingForDraft(): boolean {
      if (!isWriting()) return false;
      graceEndsAt ??= Date.now() + DRAFT_GRACE;
      return Date.now() < graceEndsAt;
    }

    let ticking = false;
    async function tick() {
      if (ticking) return;
      ticking = true;
      try {
        setExempt(isExempt());
        if (document.hidden || isLocked || isExempt()) {
          wasSpending = false;
          return;
        }
        const reply = await send('beat', { resume: !wasSpending });
        wasSpending = true;
        if (!reply || isLocked) return;
        if (reply.balanceMs > 0) {
          graceEndsAt = null;
          setFinishing(false);
        } else if (waitingForDraft()) {
          setFinishing(true);
        } else {
          lock();
        }
      } catch (error) {
        // After the extension is updated or removed, this page's copy can't reach it any more.
        if (ctx.isValid) console.warn('Kana Toll:', error);
      } finally {
        ticking = false;
      }
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'kana-toll',
      position: 'inline',
      anchor: 'html',
      append: 'last',
      onMount: (container) =>
        render(
          () => (
            <Show when={!exempt()}>
              <Show
                when={locked()}
                fallback={
                  <Timer
                    balanceMs={saved.day().balanceMs}
                    finishing={finishing()}
                    onOpen={lock}
                  />
                }
              >
                <div class="overlay" role="dialog" aria-modal="true" aria-label="Kana Toll">
                  <Quiz saved={saved} onBusy={(busy) => (isBusy = busy)} onClose={unlock} />
                </div>
              </Show>
            </Show>
          ),
          container,
        ),
      onRemove: (dispose) => dispose?.(),
    });
    ui.mount();
    host = ui.shadowHost;
    // The quiz handles its own keys. Without this, typing "n" would also open Twitter's composer.
    for (const type of ['keydown', 'keypress', 'keyup'] as const) {
      host.addEventListener(type, (event) => event.stopPropagation());
    }

    const { balanceMs } = await send('sync');
    if (balanceMs <= 0) lock();

    ctx.setInterval(tick, 1000);
    ctx.addEventListener(document, 'visibilitychange', async () => {
      if (document.hidden) {
        tick();
      } else if (isLocked && !isBusy) {
        // Time may have been earned in another tab meanwhile.
        if ((await send('sync')).balanceMs > 0) unlock();
      }
    });
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== OPEN_QUIZ) return;
      lock();
      sendResponse(true);
    });
  },
});

function Timer(props: { balanceMs: number; finishing: boolean; onOpen: () => void }) {
  const low = () => props.balanceMs <= MINUTE;
  return (
    <Show when={props.balanceMs > 0 || props.finishing}>
      <button
        class={['timer', { low: low() }]}
        title="Add more time"
        onClick={() => props.onOpen()}
      >
        <Show when={!props.finishing} fallback="Time’s up. Finish your post.">
          {timeLeft(props.balanceMs)}
          <Show when={low()}>
            <span>Add time</span>
          </Show>
        </Show>
      </button>
    </Show>
  );
}

function isWriting(): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLTextAreaElement) return el.value.trim() !== '';
  return el instanceof HTMLElement && el.isContentEditable && el.innerText.trim() !== '';
}

/** While locked, keeps scrolling, shortcuts, playback and focus away from the page underneath. */
function guardPage(
  ctx: InstanceType<typeof ContentScriptContext>,
  isBlocking: () => boolean,
  getHost: () => HTMLElement | undefined,
) {
  const onQuiz = (event: Event) => event.target === getHost();
  const listen = (types: string[], handler: (event: any) => void) => {
    for (const type of types) {
      ctx.addEventListener(window, type as 'keydown', (event) => isBlocking() && handler(event), {
        capture: true,
        passive: false,
      });
    }
  };

  listen(['keydown', 'keypress', 'keyup'], (event: KeyboardEvent) => {
    if (onQuiz(event)) return;
    event.stopImmediatePropagation();
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (!isShortcut && (event.key.length === 1 || SCROLL_KEYS.includes(event.key))) {
      event.preventDefault();
    }
  });
  listen(['wheel', 'touchmove'], (event: Event) => {
    const overlay = getHost()?.shadowRoot?.querySelector('.overlay');
    const canScroll = overlay && overlay.scrollHeight > overlay.clientHeight;
    if (!onQuiz(event) || !canScroll) event.preventDefault();
    event.stopImmediatePropagation();
  });
  // An open Twitter dialog pulls focus back to itself, which would make the quiz untypable.
  listen(['focus', 'focusin', 'blur', 'focusout'], (event: FocusEvent) => {
    if (onQuiz(event) || event.relatedTarget === getHost()) event.stopImmediatePropagation();
  });
  listen(['play'], (event: Event) => {
    if (event.target instanceof HTMLMediaElement) event.target.pause();
  });
}
