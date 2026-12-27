import '@/ui/theme.css';
import './style.css';
import { Show } from 'solid-js';
import { render } from '@solidjs/web';
import { OPEN_QUIZ, send } from '@/core/messages';
import { minutes, timeLeft } from '@/ui/format';
import { loadSaved, type Saved } from '@/ui/saved';

// Starts a new day first if needed, so yesterday's time never shows.
await send('sync');
const saved = await loadSaved();
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

async function study() {
  // Only Twitter tabs have someone listening. Anywhere else, open Twitter instead.
  const opened = await browser.tabs.sendMessage(tab?.id ?? -1, { type: OPEN_QUIZ }).catch(() => false);
  if (!opened) await browser.tabs.create({ url: 'https://x.com/home' });
  window.close();
}

function Popup(props: { saved: Saved }) {
  const day = () => props.saved.day();
  return (
    <>
      <p class="time">{day().balanceMs > 0 ? timeLeft(day().balanceMs) : '0 min'}</p>
      <p>left on Twitter</p>
      <button class="primary" onClick={study}>
        Add time
      </button>
      <Show when={day().answered > 0}>
        <p>
          Today: {day().correct} of {day().answered} correct, {minutes(day().earnedMs)} earned
        </p>
      </Show>
      <button class="link" onClick={() => browser.runtime.openOptionsPage()}>
        Settings
      </button>
    </>
  );
}

render(() => <Popup saved={saved} />, document.getElementById('app')!);
