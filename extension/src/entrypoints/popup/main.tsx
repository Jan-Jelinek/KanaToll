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
  // Only tabs on a locked site have someone listening. Anywhere else, open the first one.
  const opened = await browser.tabs.sendMessage(tab?.id ?? -1, { type: OPEN_QUIZ }).catch(() => false);
  const [site] = saved.settings().sites;
  if (!opened && site) await browser.tabs.create({ url: `https://${site.id}` });
  else if (!opened) await browser.runtime.openOptionsPage();
  window.close();
}

function Popup(props: { saved: Saved }) {
  const day = () => props.saved.day();
  return (
    <>
      <p class="time">{day().balanceMs > 0 ? timeLeft(day().balanceMs) : '0 min'}</p>
      <p>left to scroll</p>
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
