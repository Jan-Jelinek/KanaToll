import '@/ui/theme.css';
import './style.css';
import { Show } from 'solid-js';
import { render } from '@solidjs/web';
import { OPEN_QUIZ, send } from '@/core/messages';
import icon from '@/assets/icon.svg';
import { clock, hours } from '@/ui/format';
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
  window.close();
}

async function openSettings() {
  await browser.runtime.openOptionsPage();
  window.close();
}

function Popup(props: { saved: Saved }) {
  const day = () => props.saved.day();
  return (
    <>
      <header>
        <h1>
          <img src={icon} alt="" />
          Kana Toll
        </h1>
        <button
          class="settings"
          aria-label="Settings"
          title="Settings"
          onClick={() => browser.runtime.openOptionsPage()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9.9 5.3L10.2 2.6L13.8 2.6L14.1 5.3L15.3 5.8L17.4 4.1L19.9 6.6L18.2 8.7L18.7 9.9L21.4 10.2L21.4 13.8L18.7 14.1L18.2 15.3L19.9 17.4L17.4 19.9L15.3 18.2L14.1 18.7L13.8 21.4L10.2 21.4L9.9 18.7L8.7 18.2L6.6 19.9L4.1 17.4L5.8 15.3L5.3 14.1L2.6 13.8L2.6 10.2L5.3 9.9L5.8 8.7L4.1 6.6L6.6 4.1L8.7 5.8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </header>
      <Show
        when={props.saved.agreed() && props.saved.settings().sites.length > 0}
        fallback={
          <>
            <p class="waiting">Nothing is locked yet.</p>
            <button class="primary" onClick={openSettings}>
              {props.saved.agreed() ? 'Choose sites' : 'Finish setting up'}
            </button>
          </>
        }
      >
        <p class="time">{clock(day().balanceMs)}</p>
        <p>left to scroll</p>
        <button class="primary" onClick={study}>
          Add time
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h16m-6-6 6 6-6 6" />
          </svg>
        </button>
      </Show>
      <Show when={day().answered > 0}>
        <section>
          <h2>Today</h2>
          <dl>
            <Stat name="Correct" value={`${day().correct} / ${day().answered}`} />
            <Stat name="Accuracy" value={`${Math.round((100 * day().correct) / day().answered)}%`} />
            <Stat name="Time earned" value={hours(day().earnedMs)} />
          </dl>
        </section>
      </Show>
    </>
  );
}

function Stat(props: { name: string; value: string }) {
  return (
    <div>
      <dt>{props.name}</dt>
      <dd>{props.value}</dd>
    </div>
  );
}

render(() => <Popup saved={saved} />, document.getElementById('app')!);
