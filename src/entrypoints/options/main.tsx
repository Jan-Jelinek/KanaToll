import '@/ui/theme.css';
import './style.css';
import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { render } from '@solidjs/web';
import { canSelect, MIN_KANA, rowAccuracy } from '@/core/engine';
import { ROWS, romajiOf, type Group, type Row, type Script } from '@/core/kana';
import { send } from '@/core/messages';
import { PRESETS, PRESET_ORDER, type Mode } from '@/core/settings';
import { originsFor, parseSite, presetFor, PRESET_SITES, type Site } from '@/core/sites';
import { rowName } from '@/ui/format';
import { loadSaved, type Saved } from '@/ui/saved';

await send('sync');
const saved = await loadSaved();

type TabId = Script | 'sites' | 'rules';
const TABS: [TabId, string][] = [
  ['hiragana', 'Hiragana'],
  ['katakana', 'Katakana'],
  ['sites', 'Sites'],
  ['rules', 'Rules'],
];
const GROUPS: [Group, string][] = [
  ['basic', 'Basic'],
  ['dakuten', 'Voiced (が, ぱ)'],
  ['combo', 'Combinations'],
];
const MODES: [Mode, string, string][] = [
  ['choice', 'Multiple choice', 'Pick from four. Worth a little less.'],
  ['typed', 'Typed', 'Type the reading in romaji.'],
  ['mixed', 'Mixed', 'A multiple choice round, then a typed round on the same characters.'],
];

function Tabs(props: { saved: Saved; current: TabId; onSelect: (id: TabId) => void }) {
  const buttons: HTMLButtonElement[] = [];
  const count = (id: TabId) => {
    if (id === 'sites') return props.saved.settings().sites.length;
    const rows = ROWS.filter((row) => row.script === id);
    const size = (list: Row[]) => list.reduce((sum, row) => sum + row.kana.length, 0);
    const selected = props.saved.settings().rows;
    return `${size(rows.filter((row) => selected.includes(row.id)))}/${size(rows)}`;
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
            <Show when={id !== 'rules'}>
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
    send('setRows', { rows: ROWS.map((row) => row.id).filter((id) => rows.includes(id)) });
  const toggle = (id: string) =>
    save(selected().includes(id) ? selected().filter((r) => r !== id) : [...selected(), id]);

  return (
    <>
      <p>Pick the columns you want to be quizzed on. Percentages show your recent accuracy.</p>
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
                <h2>{groupName}</h2>
                <button
                  class="link"
                  aria-label={`${allOn() ? 'Clear' : 'Select all'} ${groupName}`}
                  disabled={allOn() && !canSelect(rest())}
                  onClick={() => save(allOn() ? rest() : [...rest(), ...ids()])}
                >
                  {allOn() ? 'Clear' : 'Select all'}
                </button>
                <div class="chart">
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
  const isNeeded = () =>
    props.checked &&
    !canSelect(props.saved.settings().rows.filter((id) => id !== props.row.id));
  return (
    <label
      class="column"
      title={isNeeded() ? `Keep at least ${MIN_KANA} characters selected` : undefined}
    >
      <For each={props.row.kana}>
        {(kana, i) => (
          <span class="cell" style={{ 'grid-row': lineOf(props.row, i()) }}>
            <span class="kana" lang="ja">
              {kana.id}
            </span>
            <span class="romaji">{romajiOf(kana.id)}</span>
          </span>
        )}
      </For>
      <span class="pick">
        <input
          type="checkbox"
          aria-label={`${rowName(props.row)}: ${props.row.kana.map((k) => k.id).join(' ')}`}
          checked={props.checked}
          disabled={isNeeded()}
          onChange={() => props.onToggle()}
        />
        {rowName(props.row)}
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

function Rules(props: { saved: Saved }) {
  const settings = () => props.saved.settings();
  return (
    <>
      <section>
        <h2>How to answer</h2>
        <div class="cards">
          <For each={MODES}>
            {([mode, name, description]) => (
              <label class="card">
                <input
                  type="radio"
                  name="mode"
                  checked={settings().mode === mode}
                  onChange={() => send('setMode', { mode })}
                />
                <strong>{name}</strong>
                <span>{description}</span>
              </label>
            )}
          </For>
        </div>
      </section>

      <section>
        <h2>Difficulty</h2>
        <p>Going harder applies now. Going easier waits for the next day, which starts at 4am.</p>
        <div class="cards">
          <For each={PRESET_ORDER}>
            {(id) => {
              const preset = PRESETS[id];
              return (
                <label class="card">
                  <input
                    type="radio"
                    name="preset"
                    checked={(settings().nextPreset ?? settings().preset) === id}
                    onChange={() => send('setPreset', { preset: id })}
                  />
                  <strong>{preset.label}</strong>
                  <span>
                    Perfect round: {preset.choice} min multiple choice, {preset.typed} min typed
                  </span>
                  <span>Each miss: −{preset.penalty} min</span>
                  <span>Save up to {preset.cap} min</span>
                </label>
              );
            }}
          </For>
        </div>
        <Show when={settings().nextPreset}>
          {(next) => (
            <p class="notice" role="status">
              {PRESETS[next()].label} starts at 4am. You’re on {PRESETS[settings().preset].label}{' '}
              until then.
            </p>
          )}
        </Show>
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
            id === 'rules' ? (
              <Rules saved={props.saved} />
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
