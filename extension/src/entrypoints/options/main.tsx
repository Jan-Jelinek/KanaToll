import '@/ui/theme.css';
import './style.css';
import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { render } from '@solidjs/web';
import {
  canStudy,
  hasQuestions,
  MIN_KANA,
  perfectRound,
  rowAccuracy,
  SKIP_MINUTES,
} from '@/core/engine';
import { ROWS, romajiOf, type Group, type Row, type Script } from '@/core/kana';
import { send } from '@/core/messages';
import { MAX_CAP, MAX_POINTS, MAX_QUESTIONS, PRESETS, type Scoring } from '@/core/settings';
import { originsFor, parseSite, presetFor, PRESET_SITES, type Site } from '@/core/sites';
import { minutes, rowName, selectedCount, timeLeft } from '@/ui/format';
import { loadSaved, type Saved } from '@/ui/saved';

await send('sync');
const saved = await loadSaved();

type TabId = Script | 'sites' | 'configuration';
const TABS: [TabId, string][] = [
  ['hiragana', 'Hiragana'],
  ['katakana', 'Katakana'],
  ['sites', 'Sites'],
  ['configuration', 'Configuration'],
];
const GROUPS: [Group, string][] = [
  ['basic', 'Basic'],
  ['dakuten', 'Voiced (が, ぱ)'],
  ['combo', 'Combinations'],
  ['words', 'Words'],
];
const COUNTS: ['choiceCount' | 'typedCount', string][] = [
  ['choiceCount', 'Multiple choice questions'],
  ['typedCount', 'Typed questions'],
];
const SCORES: [keyof Scoring, string, number][] = [
  ['choiceRight', 'Minutes added per correct multiple choice question', MAX_POINTS],
  ['choiceWrong', 'Minutes deducted per wrong multiple choice question', MAX_POINTS],
  ['typedRight', 'Minutes added per correct typed question', MAX_POINTS],
  ['typedWrong', 'Minutes deducted per wrong typed question', MAX_POINTS],
  ['cap', 'Max minutes saved', MAX_CAP],
];
const PRESET_BUTTONS: [keyof typeof PRESETS, string][] = [
  ['casual', 'Casual preset'],
  ['regular', 'Regular preset'],
  ['hard', 'Hard preset'],
];

function Tabs(props: { saved: Saved; current: TabId; onSelect: (id: TabId) => void }) {
  const buttons: HTMLButtonElement[] = [];
  const count = (id: TabId) => {
    if (id === 'sites') return props.saved.settings().sites.length;
    return id === 'configuration' ? '' : selectedCount(id, props.saved.settings().rows);
  };
  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const from = TABS.findIndex(([id]) => id === props.current);
    const to = (from + step + TABS.length) % TABS.length;
    props.onSelect(TABS[to]![0]);
    buttons[to]!.focus();
  }
  return (
    <div class="tabs" role="tablist" aria-label="Settings" onKeyDown={onKeyDown}>
      <For each={TABS}>
        {([id, name], i) => (
          <button
            ref={(el) => (buttons[i()] = el)}
            id={`tab-${id}`}
            role="tab"
            aria-selected={props.current === id ? 'true' : 'false'}
            aria-controls="panel"
            tabindex={props.current === id ? 0 : -1}
            onClick={() => props.onSelect(id)}
          >
            {name}
            <Show when={id !== 'configuration'}>
              <span class="count">{count(id)}</span>
            </Show>
          </button>
        )}
      </For>
    </div>
  );
}

function Charts(props: { saved: Saved; script: Script }) {
  const selected = () => props.saved.settings().rows;
  // Kept in teaching order, because new characters are introduced in this order.
  const save = (rows: string[]) =>
    send('changeSettings', { rows: ROWS.map((row) => row.id).filter((id) => rows.includes(id)) });
  const toggle = (id: string) =>
    save(selected().includes(id) ? selected().filter((r) => r !== id) : [...selected(), id]);

  return (
    <>
      <p role="status">
        <Show
          when={canStudy(selected())}
          fallback={
            <span class="notice">
              Select at least {MIN_KANA} characters, hiragana or katakana, to start a round.
            </span>
          }
        >
          Pick the columns you want to be quizzed on. Percentages show your recent accuracy.
        </Show>
      </p>
      <div class="charts">
        <For each={GROUPS}>
          {([group, groupName]) => {
            const rows = () =>
              ROWS.filter((row) => row.script === props.script && row.group === group);
            const ids = () => rows().map((row) => row.id);
            const allOn = () => ids().every((id) => selected().includes(id));
            const rest = () => selected().filter((id) => !ids().includes(id));
            return (
              <div class={['group', group]} role="group" aria-label={groupName}>
                <h2>
                  {groupName}
                  <span class="count">{selectedCount(props.script, selected(), group)}</span>
                </h2>
                <button
                  class="link"
                  aria-label={`${allOn() ? 'Clear' : 'Select all'} ${groupName}`}
                  onClick={() => save(allOn() ? rest() : [...rest(), ...ids()])}
                >
                  {allOn() ? 'Clear' : 'Select all'}
                </button>
                <Show when={group === 'basic'}>
                  <span class="direction">← Start right to left</span>
                </Show>
                <div class={group === 'words' ? 'list' : 'chart'}>
                  <For each={rows()}>
                    {(row) => (
                      <Column
                        row={row}
                        saved={props.saved}
                        checked={selected().includes(row.id)}
                        onToggle={() => toggle(row.id)}
                      />
                    )}
                  </For>
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </>
  );
}

/** Lines characters up by vowel, which leaves the usual gaps in や ゆ よ and わ を. */
function lineOf(row: Row, index: number): number {
  if (row.group === 'combo') return index + 1;
  const vowel = 'aiueo'.indexOf(romajiOf(row.kana[index]!.id).at(-1)!);
  return Math.max(vowel, 0) + 1; // ん has no vowel, so it goes at the top.
}

function Column(props: { row: Row; saved: Saved; checked: boolean; onToggle: () => void }) {
  const accuracy = () => rowAccuracy(props.row, props.saved.cards());
  const isWords = props.row.group === 'words';
  const name = isWords ? 'All words' : rowName(props.row);
  return (
    <label class="column">
      <For each={props.row.kana}>
        {(kana, i) => (
          <span class="cell" style={isWords ? {} : { 'grid-row': lineOf(props.row, i()) }}>
            <span class="kana" lang="ja">
              {kana.id}
            </span>
            <span class="romaji">{romajiOf(kana.id)}</span>
            <Show when={kana.meaning}>
              <span class="meaning">{kana.meaning}</span>
            </Show>
          </span>
        )}
      </For>
      <span class="pick">
        <input
          type="checkbox"
          aria-label={isWords ? name : `${name}: ${props.row.kana.map((k) => k.id).join(' ')}`}
          checked={props.checked}
          onChange={() => props.onToggle()}
        />
        {name}
      </span>
      <Show when={accuracy() !== null}>
        <span class="accuracy">{Math.round(accuracy()! * 100)}%</span>
      </Show>
    </label>
  );
}

/** Must be called directly from a click: browsers only allow the question then. */
async function lockSite(id: string): Promise<boolean> {
  const allowed = await browser.permissions.request({ origins: originsFor(id) });
  if (allowed) await send('addSite', { id });
  return allowed;
}

function Sites(props: { saved: Saved }) {
  const sites = () => props.saved.settings().sites;
  const siteFor = (id: string) => sites().find((site) => site.id === id);
  const isOn = (id: string) => siteFor(id)?.leaving === false;
  const custom = () => sites().filter((site) => !presetFor(site.id));
  const [message, setMessage] = createSignal('');
  let input!: HTMLInputElement;

  // Access can be taken away in the browser's own settings, so check for it.
  const [noAccess, setNoAccess] = createSignal<string[]>([]);
  async function checkAccess(list: Site[]) {
    const missing = await Promise.all(
      list.map(async ({ id }) =>
        (await browser.permissions.contains({ origins: originsFor(id) })) ? [] : [id],
      ),
    );
    setNoAccess(missing.flat());
  }
  createEffect(sites, (list) => void checkAccess(list));
  onSettled(() => {
    const recheck = () => void checkAccess(sites());
    browser.permissions.onAdded.addListener(recheck);
    browser.permissions.onRemoved.addListener(recheck);
    return () => {
      browser.permissions.onAdded.removeListener(recheck);
      browser.permissions.onRemoved.removeListener(recheck);
    };
  });

  async function toggle(box: HTMLInputElement, id: string) {
    if (!box.checked) await send('removeSite', { id });
    else if (!(await lockSite(id))) box.checked = false;
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    const id = parseSite(input.value);
    if (!id) return setMessage('That doesn’t look like a web address. Try example.com.');
    if (isOn(id)) return setMessage(`${id} is already on your list.`);
    if (!(await lockSite(id))) {
      return setMessage(`${id} wasn’t added, because your browser needs your permission first.`);
    }
    input.value = '';
    setMessage('');
  }

  const Status = (status: { site: Site | undefined }) => (
    <Show when={status.site}>
      {(site) => (
        <Show
          when={site().leaving}
          fallback={
            <Show when={noAccess().includes(site().id)}>
              <span class="status">
                Not working without access.{' '}
                <button class="link" onClick={() => lockSite(site().id)}>
                  Allow access
                </button>
              </span>
            </Show>
          }
        >
          <span class="status">Stays locked until 4am</span>
        </Show>
      )}
    </Show>
  );

  return (
    <>
      <p>
        These sites stay locked until you earn time, and they all share the same minutes. Your
        browser asks for access the first time you add one.
      </p>
      <p>
        Adding a site applies now. Removing one waits for the next day, unless you added it today.
      </p>
      <div class="sites">
        <section>
          <h2>Popular sites</h2>
          <ul>
            <For each={PRESET_SITES}>
              {(preset) => {
                const isIncluded = () => preset.partOf !== undefined && isOn(preset.partOf);
                return (
                  <li>
                    <label>
                      <input
                        type="checkbox"
                        checked={isIncluded() || isOn(preset.id)}
                        disabled={isIncluded()}
                        onChange={(event) => toggle(event.currentTarget, preset.id)}
                      />
                      {preset.name}
                    </label>
                    <Show
                      when={isIncluded()}
                      fallback={<Status site={siteFor(preset.id)} />}
                    >
                      <span class="status">Included with {presetFor(preset.partOf!)!.name}</span>
                    </Show>
                  </li>
                );
              }}
            </For>
          </ul>
        </section>
        <section>
          <h2>Your own</h2>
          <form onSubmit={add}>
            <input
              ref={input}
              type="text"
              inputmode="url"
              aria-label="Site address"
              placeholder="example.com"
              autocomplete="off"
              autocapitalize="off"
              spellcheck={false}
            />
            <button class="primary" type="submit">
              Add site
            </button>
          </form>
          <p class="message" role="status">
            {message()}
          </p>
          <ul>
            <For each={custom()} keyed={(site) => site.id}>
              {(site) => (
                <li>
                  <span class="domain">{site().id}</span>
                  <Status site={site()} />
                  <button
                    class="link"
                    aria-label={`${site().leaving ? 'Keep' : 'Remove'} ${site().id}`}
                    onClick={() =>
                      site().leaving
                        ? lockSite(site().id)
                        : send('removeSite', { id: site().id })
                    }
                  >
                    {site().leaving ? 'Keep' : 'Remove'}
                  </button>
                </li>
              )}
            </For>
          </ul>
        </section>
      </div>
    </>
  );
}

/** Saves when you're done typing, so 15 doesn't count as 1 on the way. */
function NumberRow(props: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onSave: (value: number) => void;
}) {
  function save(input: HTMLInputElement) {
    const typed = input.value === '' ? props.value : Math.round(Number(input.value));
    const value = Math.min(props.max, Math.max(props.min ?? 0, typed));
    input.value = String(value);
    if (value !== props.value) props.onSave(value);
  }
  return (
    <li>
      <label>
        <input
          class="number"
          type="number"
          min={props.min ?? 0}
          max={props.max}
          value={props.value}
          onChange={(event) => save(event.currentTarget)}
        />
        {props.label}
      </label>
    </li>
  );
}

function Configuration(props: { saved: Saved }) {
  const settings = () => props.saved.settings();
  const day = () => props.saved.day();
  const scoring = () => settings().scoring;
  const isOn = (preset: Scoring) => SCORES.every(([key]) => preset[key] === scoring()[key]);
  return (
    <>
      <section>
        <h2>Questions per round</h2>
        <ul>
          <For each={COUNTS}>
            {([key, label]) => (
              <NumberRow
                label={label}
                value={settings()[key]}
                max={MAX_QUESTIONS}
                onSave={(value) => send('changeSettings', { [key]: value })}
              />
            )}
          </For>
        </ul>
        <p role="status">
          <Show
            when={hasQuestions(settings())}
            fallback={<span class="notice">Add at least one question to start a round.</span>}
          >
            A perfect round earns {minutes(perfectRound(settings()))}.
          </Show>
        </p>
      </section>

      <section>
        <h2>Scoring</h2>
        <ul>
          <For each={SCORES}>
            {([key, label, max]) => (
              <NumberRow
                label={label}
                value={scoring()[key]}
                min={key === 'cap' ? 1 : 0}
                max={max}
                onSave={(value) =>
                  send('changeSettings', { scoring: { ...scoring(), [key]: value } })
                }
              />
            )}
          </For>
        </ul>
        <div class="presets">
          <For each={PRESET_BUTTONS}>
            {([id, name]) => (
              <button
                class="secondary"
                aria-pressed={isOn(PRESETS[id]) ? 'true' : 'false'}
                onClick={() => send('changeSettings', { scoring: PRESETS[id] })}
              >
                {name}
              </button>
            )}
          </For>
        </div>
      </section>

      <section>
        <h2>Options</h2>
        <ul>
          <li>
            <label>
              <input
                type="checkbox"
                checked={settings().dailySkip}
                onChange={(event) =>
                  send('changeSettings', { dailySkip: event.currentTarget.checked })
                }
              />
              Enable daily free {SKIP_MINUTES} min skip
            </label>
            <Show when={settings().dailySkip && settings().scoring.cap < SKIP_MINUTES}>
              <span class="status">Needs max minutes saved of {SKIP_MINUTES} or more</span>
            </Show>
          </li>
          <li>
            <label>
              <input
                type="checkbox"
                checked={settings().skipAnimations}
                onChange={(event) =>
                  send('changeSettings', { skipAnimations: event.currentTarget.checked })
                }
              />
              Skip animations
            </label>
            <span class="status">No red circle, no “Just this once”</span>
          </li>
        </ul>
      </section>

      <section>
        <h2>Today</h2>
        <ul>
          <li>
            <strong>Banked time</strong>
            <span class="status">
              {day().balanceMs === 0 ? 'None' : timeLeft(day().balanceMs)}
            </span>
            <button
              class="secondary"
              disabled={day().balanceMs === 0}
              onClick={() => send('resetBank')}
            >
              Reset banked time
            </button>
          </li>
          <li>
            <strong>Free {SKIP_MINUTES} min skip</strong>
            <span class="status">
              {!settings().dailySkip ? 'Turned off' : day().skipUsed ? 'Used today' : 'Not used yet'}
            </span>
            <button
              class="secondary"
              disabled={!day().skipUsed}
              onClick={() => send('resetSkip')}
            >
              Reset free skip
            </button>
          </li>
        </ul>
      </section>
    </>
  );
}

function Options(props: { saved: Saved }) {
  // The tab lives in the address, so reloading keeps your place.
  const fromHash = TABS.find(([id]) => `#${id}` === location.hash)?.[0];
  const [tab, setTab] = createSignal<TabId>(fromHash ?? 'hiragana');
  function select(id: TabId) {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  }
  return (
    <>
      <h1>Kana Toll</h1>
      <Tabs saved={props.saved} current={tab()} onSelect={select} />
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab()}`}>
        <Show when={tab()} keyed>
          {(id) =>
            id === 'configuration' ? (
              <Configuration saved={props.saved} />
            ) : id === 'sites' ? (
              <Sites saved={props.saved} />
            ) : (
              <Charts saved={props.saved} script={id} />
            )
          }
        </Show>
      </div>
    </>
  );
}

render(() => <Options saved={saved} />, document.getElementById('app')!);
