import { createSignal, Show } from 'solid-js';
import { render } from '@solidjs/web';
import { MINUTE } from '@/core/engine';
import { OPEN_QUIZ, PING, send } from '@/core/messages';
import { presetFor, sitesLocking } from '@/core/sites';
import { timeLeft } from '@/ui/format';
import { Quiz } from '@/ui/Quiz';
import { loadSaved } from '@/ui/saved';
import theme from '@/ui/theme.css?inline';
import { SkipBlast } from './SkipBlast';
import styles from './style.css?inline';

/** Time to finish a half-written post after the clock hits zero. */
const DRAFT_GRACE = 2 * MINUTE;
/** Signing in, including "Sign in with ..." for other sites, is never locked. */
const SIGN_IN_PATH =
  /^\/(log-?in(\.php)?|log-?out|sign-?in|sign-?up|register|accounts?|auth|sso|oauth2?|authorize|checkpoint|recover|i\/flow|i\/oauth2|api\/v1\/authorize|(v[\d.]+\/)?dialog)(\/|$)/i;
const SCROLL_KEYS = [' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

export default defineContentScript({
  // The background script decides where this runs, based on the settings.
  registration: 'runtime',
  noScriptStartedPostMessage: true,

  async main(ctx) {
    // Plain variables drive the logic. The signals mirror them for the UI.
    let isLocked = false;
    let isBusy = false;
    /** You opened it yourself to add time, instead of running out. */
    let isByChoice = false;
    let wasSpending = false;
    let graceEndsAt: number | null = null;
    let shadow: ShadowRoot | undefined;
    const [locked, setLocked] = createSignal(false);
    const [finishing, setFinishing] = createSignal(false);
    const [skipping, setSkipping] = createSignal(false);

    // Registered before anything async, so these run ahead of the site's own listeners.
    guardPage(
      ctx,
      () => isLocked,
      () => shadow,
    );

    const saved = await loadSaved();
    const lockedBy = () =>
      SIGN_IN_PATH.test(location.pathname)
        ? []
        : sitesLocking(location.hostname, location.pathname, saved.settings().sites);
    let isFree = lockedBy().length === 0;
    const [free, setFree] = createSignal(isFree);
    /** What to call the locked part, when the rest of the site is open. */
    const [part, setPart] = createSignal<string | undefined>(undefined);

    /** The address or the list can change at any time, without the page loading again. */
    function updatePlace() {
      const sites = lockedBy();
      const presets = sites.map((site) => presetFor(site.id));
      setPart(presets.every((preset) => preset?.path) ? presets[0]?.name : undefined);
      isFree = sites.length === 0;
      setFree(isFree);
      if (isFree && isLocked) unlock();
    }

    function lock(byChoice = false) {
      if (!isLocked) isByChoice = byChoice;
      isLocked = true;
      graceEndsAt = null;
      setFinishing(false);
      setLocked(true);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
      document.querySelectorAll<HTMLMediaElement>('video, audio').forEach((el) => el.pause());
    }

    function unlock() {
      isLocked = false;
      isBusy = false;
      setLocked(false);
      setSkipping(false);
    }

    function startSkip() {
      isBusy = true;
      if (saved.settings().skipAnimations) finishSkip();
      else setSkipping(true);
    }

    /** The skip is only spent now, so closing the tab during the animation doesn't waste it. */
    async function finishSkip() {
      const reply = await send('useSkip').catch(() => undefined);
      if (reply?.used) return unlock();
      isBusy = false;
      setSkipping(false);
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
        updatePlace();
        if (document.hidden || isLocked || isFree) {
          wasSpending = false;
          return;
        }
        const reply = await send('beat', { resume: !wasSpending });
        wasSpending = true;
        if (!reply || isLocked || lockedBy().length === 0) return;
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
      // So the website can't read your time or your answers.
      mode: 'closed',
      position: 'inline',
      anchor: 'html',
      append: 'last',
      css: theme + styles,
      onMount: (container) =>
        render(
          () => (
            <Show when={!free()}>
              <Show
                when={locked()}
                fallback={
                  <Timer
                    balanceMs={saved.day().balanceMs}
                    finishing={finishing()}
                    onOpen={() => lock(true)}
                  />
                }
              >
                <div
                  class={['overlay', { skipping: skipping() }]}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Kana Toll"
                >
                  <Quiz
                    saved={saved}
                    onBusy={(busy) => (isBusy = busy)}
                    onSkip={startSkip}
                    onClose={unlock}
                  />
                  <Show when={part()}>
                    <a class="link" href="/">
                      Leave {part()}
                    </a>
                  </Show>
                  <Show when={skipping()}>
                    <SkipBlast onDone={finishSkip} />
                  </Show>
                </div>
              </Show>
            </Show>
          ),
          container,
        ),
      onRemove: (dispose) => dispose?.(),
    });
    // A newer copy of this script may have started while this one was loading. It takes over.
    if (ctx.isInvalid) return;
    ui.mount();
    shadow = ui.shadow;
    // The quiz handles its own keys. Without this, typing "n" would also open a new post on Twitter.
    for (const type of ['keydown', 'keypress', 'keyup'] as const) {
      ui.shadowHost.addEventListener(type, (event) => event.stopPropagation());
    }

    updatePlace();
    const { balanceMs } = await send('sync');
    if (balanceMs <= 0 && !isFree) lock();

    ctx.setInterval(tick, 1000);
    // This fires just before the address changes, hence the short wait.
    ctx.addEventListener(window, 'wxt:locationchange', () => void ctx.setTimeout(tick, 50));
    ctx.addEventListener(document, 'visibilitychange', async () => {
      if (document.hidden) {
        tick();
      } else if (isLocked && !isBusy && !isByChoice) {
        // Time may have been earned in another tab meanwhile.
        if ((await send('sync')).balanceMs > 0) unlock();
      }
    });
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (ctx.isInvalid || (message?.type !== OPEN_QUIZ && message?.type !== PING)) return;
      if (message.type === OPEN_QUIZ && !isFree) lock(true);
      sendResponse(message.type === PING || !isFree);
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
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; // Reddit's composer
  if (el instanceof HTMLTextAreaElement) return el.value.trim() !== '';
  return el instanceof HTMLElement && el.isContentEditable && el.innerText.trim() !== '';
}

/** While locked, keeps scrolling, shortcuts, playback and focus away from the page underneath. */
function guardPage(
  ctx: InstanceType<typeof ContentScriptContext>,
  isBlocking: () => boolean,
  getShadow: () => ShadowRoot | undefined,
) {
  const isHost = (target: EventTarget | null) => !!target && target === getShadow()?.host;
  const onQuiz = (event: Event) => isHost(event.target);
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
    const overlay = getShadow()?.querySelector('.overlay');
    const canScroll = overlay && overlay.scrollHeight > overlay.clientHeight;
    if (!onQuiz(event) || !canScroll) event.preventDefault();
    event.stopImmediatePropagation();
  });
  // An open dialog on the page can pull focus back to itself, which would make the quiz untypable.
  listen(['focus', 'focusin', 'blur', 'focusout'], (event: FocusEvent) => {
    if (onQuiz(event) || isHost(event.relatedTarget)) event.stopImmediatePropagation();
  });
  listen(['play'], (event: Event) => {
    if (event.target instanceof HTMLMediaElement) event.target.pause();
  });
}
