import '@/ui/theme.css';
import './style.css';
import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { render } from '@solidjs/web';
import {
  accuracyOf,
  canStudy,
  hasQuestions,
  isNew,
  MIN_KANA,
  MINUTE,
  perfectRound,
  selectedIn,
  SKIP_MINUTES,
} from '@/core/engine';
import { inTeachingOrder, ROWS, romajiOf, type Group, type Row, type Script } from '@/core/kana';
import { send } from '@/core/messages';
import {
  MAX_CAP,
  MAX_POINTS,
  MAX_QUESTIONS,
  PRESETS,
  type QuestionOrder,
  type Scoring,
} from '@/core/settings';
import { originsFor, parseSite, presetFor, PRESET_SITES, type Site } from '@/core/sites';
import { selectedCount, timeLeft } from '@/ui/format';
import { loadSaved, type Saved } from '@/ui/saved';
import icon from '@/assets/icon.svg';
import night from '@/assets/night-wide.svg';
import gate from '@/assets/sekisho.svg';
import { PRIVACY, Welcome } from './Welcome';

await send('sync');
const saved = await loadSaved();

type TabId = Script | 'sites' | 'configuration';
const TABS: [TabId | 'kanji', string][] = [
  ['hiragana', 'Hiragana'],
  ['katakana', 'Katakana'],
  ['kanji', 'Kanji'],
  ['sites', 'Sites'],
  ['configuration', 'Configuration'],
];
// Kanji is only announced for now, so it can't be opened.
const OPEN_TABS = TABS.map(([id]) => id).filter((id) => id !== 'kanji');
const GROUPS: [Group, string][] = [
  ['basic', 'Basic'],
  ['dakuten', 'Dakuten & handakuten'],
  ['combo', 'Yōon'],
  ['words', 'Words'],
];
const QUESTION_TYPES = [
  { name: 'Multiple choice', count: 'choiceCount', right: 'choiceRight', wrong: 'choiceWrong' },
  { name: 'Typed', count: 'typedCount', right: 'typedRight', wrong: 'typedWrong' },
] as const;
const PRESET_BUTTONS: [keyof typeof PRESETS, string][] = [
  ['casual', 'Casual'],
  ['regular', 'Regular'],
  ['hard', 'Hard'],
];

const ORDERS: [QuestionOrder, string][] = [
  ['choiceFirst', 'Multiple choice first'],
  ['typedFirst', 'Typed first'],
  ['alternating', 'Alternating'],
  ['random', 'Random'],
];

function Tabs(props: { saved: Saved; current: TabId; onSelect: (id: TabId) => void }) {
  const buttons: Partial<Record<TabId, HTMLButtonElement>> = {};
  const count = (id: TabId) => {
    if (id === 'sites') return props.saved.settings().sites.length;
    return id === 'configuration' ? '' : selectedCount(id, props.saved.settings().kana);
  };
  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const from = OPEN_TABS.indexOf(props.current);
    const to = OPEN_TABS[(from + step + OPEN_TABS.length) % OPEN_TABS.length]!;
    props.onSelect(to);
    buttons[to]!.focus();
  }
  return (
    <div class="tabs" role="tablist" aria-label="Settings" onKeyDown={onKeyDown}>
      <For each={TABS}>
        {([id, name]) =>
          id === 'kanji' ? (
            <button role="tab" aria-selected="false" disabled>
              {name} <span class="pill">Coming soon</span>
            </button>
          ) : (
            <button
              ref={(el) => (buttons[id] = el)}
              id={`tab-${id}`}
              role="tab"
              aria-selected={props.current === id ? 'true' : 'false'}
              aria-controls="panel"
              tabindex={props.current === id ? 0 : -1}
              onClick={() => props.onSelect(id)}
            >
              {name}
              <Show when={id !== 'configuration'}>
                <span class="pill">{count(id)}</span>
              </Show>
            </button>
          )
        }
      </For>
    </div>
  );
}

function Charts(props: { saved: Saved; script: Script }) {
  const settings = () => props.saved.settings();
  const selected = () => settings().kana;
  /** What is selected on this tab, words too. */
  const here = () =>
    ROWS.filter((row) => row.script === props.script).flatMap((row) => selectedIn(row, selected()));
  const newHere = () => here().filter((id) => isNew(id, props.saved.cards()));
  /** Turns all of them on, or all of them off if they already were on. */
  function toggle(ids: string[]) {
    const rest = selected().filter((id) => !ids.includes(id));
    const allOn = ids.every((id) => selected().includes(id));
    send('changeSettings', { kana: allOn ? rest : inTeachingOrder([...rest, ...ids]) });
  }

  return (
    <>
      <div class="intro">
        <p role="status">
          <Show
            when={canStudy(selected())}
            fallback={
              <span class="notice">
                Select at least {MIN_KANA} characters, hiragana or katakana, to start a round.
              </span>
            }
          >
            Select whole columns or choose individual kana.
          </Show>
        </p>
        <div class="about-new">
          <p>New ones have a dashed border and are introduced before you’re asked.</p>
          <div>
            <button
              class="secondary"
              disabled={newHere().length === 0}
              onClick={() => send('markSeen', { ids: here(), seen: true })}
            >
              Mark selected as seen
            </button>
            <button
              class="secondary"
              disabled={newHere().length === here().length}
              onClick={() => send('markSeen', { ids: here(), seen: false })}
            >
              Mark selected as new
            </button>
          </div>
        </div>
        <Show when={settings().showAccuracy}>
          <p>Percentages are your recent answers. They show once each kana has had 3.</p>
        </Show>
      </div>
      <For each={GROUPS}>
        {([group, groupName]) => {
          const rows = () =>
            ROWS.filter((row) => row.script === props.script && row.group === group);
          const ids = () => rows().flatMap((row) => row.kana.map((k) => k.id));
          const action = () =>
            ids().every((id) => selected().includes(id)) ? 'Clear all' : 'Select all';
          return (
            <div class={['group', group]} role="group" aria-label={groupName}>
              <h2>
                {groupName}
                <span class="count">{selectedCount(props.script, selected(), group)}</span>
              </h2>
              <button
                class="link"
                aria-label={`${action()} ${groupName}`}
                onClick={() => toggle(ids())}
              >
                {action()}
              </button>
              <Show when={group === 'basic'}>
                <span class="direction">← Read right to left</span>
              </Show>
              <div class={group === 'words' ? 'list' : 'chart'}>
                <For each={rows()}>
                  {(row) => <Column row={row} saved={props.saved} onToggle={toggle} />}
                </For>
              </div>
            </div>
          );
        }}
      </For>
    </>
  );
}

/** Lines characters up by vowel, which leaves the usual gaps in や ゆ よ and わ を. */
function lineOf(row: Row, index: number): number {
  if (row.group === 'combo') return index + 1;
  const vowel = 'aiueo'.indexOf(romajiOf(row.kana[index]!.id).at(-1)!);
  return Math.max(vowel, 0) + 1; // ん has no vowel, so it goes at the top.
}

/** A column of characters to pick from. Words come as one big column that is all or nothing. */
function Column(props: { row: Row; saved: Saved; onToggle: (ids: string[]) => void }) {
  const ids = props.row.kana.map((k) => k.id);
  const isWords = props.row.group === 'words';
  const name = isWords ? 'All words' : romajiOf(ids[0]!);
  const settings = () => props.saved.settings();
  const picked = () => selectedIn(props.row, settings().kana);
  const isAll = () => picked().length === ids.length;
  const isNewHere = (id: string) => isNew(id, props.saved.cards());
  const accuracy = () =>
    accuracyOf(picked().length > 0 ? picked() : ids, props.saved.cards());
  let box!: HTMLInputElement;
  createEffect(
    () => picked().length > 0 && !isAll(),
    (some) => {
      box.indeterminate = some;
    },
  );
  return (
    <div class="column">
      <label class="pick">
        <input
          ref={box}
          type="checkbox"
          aria-label={isWords ? name : `${name}: ${ids.join(' ')}`}
          checked={isAll()}
          onChange={() => props.onToggle(ids)}
        />
        {name}
      </label>
      <For each={props.row.kana}>
        {(kana, i) => (
          <button
            class={['cell', { new: isNewHere(kana.id) }]}
            title={isNewHere(kana.id) ? 'New' : undefined}
            style={isWords ? {} : { 'grid-row': lineOf(props.row, i()) + 1 }}
            aria-pressed={picked().includes(kana.id) ? 'true' : 'false'}
            onClick={() => props.onToggle(isWords ? ids : [kana.id])}
          >
            <span class="kana" lang="ja">
              {kana.id}
            </span>
            <span class="romaji">{romajiOf(kana.id)}</span>
            <Show when={kana.meaning}>
              <span class="meaning">{kana.meaning}</span>
            </Show>
          </button>
        )}
      </For>
      <Show when={settings().showAccuracy}>
        <span class="accuracy">
          {accuracy() === null ? '–' : `${Math.round(accuracy()! * 100)}%`}
        </span>
      </Show>
    </div>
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
  const isOn = (id: string) => sites().some((site) => site.id === id);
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

  const Status = (status: { id: string }) => (
    <Show when={isOn(status.id) && noAccess().includes(status.id)}>
      <span class="status">
        Not working without access.{' '}
        <button class="link" onClick={() => lockSite(status.id)}>
          Allow access
        </button>
      </span>
    </Show>
  );

  return (
    <>
      <p>
        Pick the sites to lock. They stay locked until you earn time, and they all share the same
        minutes. Your browser asks for access when you add one.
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
                      fallback={<Status id={preset.id} />}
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
                  <Status id={site().id} />
                  <button
                    class="link"
                    aria-label={`Remove ${site().id}`}
                    onClick={() => send('removeSite', { id: site().id })}
                  >
                    Remove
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

/** A number to type, or to change with the buttons or arrow keys. Saves when you're done typing. */
function Stepper(props: {
  /** Says what the number is, for screen readers. */
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  sign?: '+' | '−';
  unit?: string;
  onSave: (value: number) => void;
}) {
  let input!: HTMLInputElement;
  const min = () => props.min ?? 0;
  const show = (value: number) =>
    `${value > 0 ? (props.sign ?? '') : ''}${value}${props.unit ? ` ${props.unit}` : ''}`;

  function typed(): number {
    const [number] = input.value.replace('−', '-').match(/-?\d+(\.\d+)?/) ?? [];
    if (number === undefined) return props.value;
    // "-3" and "3" both mean minus three where the number is a deduction.
    return Math.round(props.sign === '−' ? Math.abs(Number(number)) : Number(number));
  }
  function save(wanted: number) {
    const value = Math.min(props.max, Math.max(min(), wanted));
    input.value = show(value);
    if (value !== props.value) props.onSave(value);
  }
  /** Lands on whole steps, so from 1 in steps of 5 the next one is 5. */
  function move(direction: 1 | -1) {
    const step = props.step ?? 1;
    const steps = typed() / step;
    save((direction === 1 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * step);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    move(event.key === 'ArrowUp' ? 1 : -1);
    input.select(); // So typing still replaces the number.
  }
  return (
    <div class="stepper">
      {/* The arrow keys do the same, so Tab goes from number to number. */}
      <button
        tabindex={-1}
        aria-label={`Lower: ${props.label}`}
        disabled={props.value <= min()}
        onClick={() => move(-1)}
      >
        −
      </button>
      <input
        ref={input}
        class={{ plus: props.sign === '+', minus: props.sign === '−' }}
        role="spinbutton"
        inputmode="numeric"
        autocomplete="off"
        aria-label={props.label}
        aria-valuenow={props.value}
        aria-valuemin={min()}
        aria-valuemax={props.max}
        value={show(props.value)}
        onFocus={() => input.select()}
        onKeyDown={onKeyDown}
        onChange={() => save(typed())}
      />
      <button
        tabindex={-1}
        aria-label={`Raise: ${props.label}`}
        disabled={props.value >= props.max}
        onClick={() => move(1)}
      >
        +
      </button>
    </div>
  );
}

function PerfectRound(props: { saved: Saved }) {
  const settings = () => props.saved.settings();
  const cap = () => settings().scoring.cap;
  const count = () => settings().choiceCount + settings().typedCount;
  const parts = () =>
    QUESTION_TYPES.map(({ name, count, right }) => {
      const [questions, each] = [settings()[count], settings().scoring[right]];
      return { name, questions, each, total: questions * each };
    });
  const earned = () => perfectRound(settings()) / MINUTE;
  const isCapped = () => parts().reduce((sum, part) => sum + part.total, 0) > cap();
  const percent = () => Math.round((100 * earned()) / cap());
  return (
    <section class="perfect">
      <div class="heading">
        <h2>Perfect round</h2>
        <p>
          {count()} {count() === 1 ? 'question' : 'questions'}
        </p>
      </div>
      <div role="status">
        <p class="worth">
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="16" />
            <path d="M12 12h12v12H12z" />
          </svg>
          +{earned()} min
        </p>
        <Show
          when={hasQuestions(settings())}
          fallback={<p class="notice">Add at least one question to start a round.</p>}
        >
          <p>{isCapped() ? 'As much as you can bank' : 'From an empty time balance'}</p>
        </Show>
      </div>
      <div class="bar" aria-hidden="true">
        <span style={{ width: `${percent()}%` }} />
      </div>
      <div class="heading">
        <span>
          {earned()} of {cap()} min
        </span>
        <span class="percent">{percent()}%</span>
      </div>
      <dl>
        <For each={parts()} keyed={false}>
          {(part) => (
            <div>
              <dt>
                {part().name}
                <span>
                  {part().questions} × {part().each} min
                </span>
              </dt>
              <dd>+{part().total} min</dd>
            </div>
          )}
        </For>
      </dl>
    </section>
  );
}

/** A row of buttons where one is on, or none. */
function Segments<T extends string>(props: {
  labelledBy: string;
  options: [T, string][];
  isOn: (id: T) => boolean;
  onPick: (id: T) => void;
}) {
  return (
    <div class="segments" role="group" aria-labelledby={props.labelledBy}>
      <For each={props.options}>
        {([id, name]) => (
          <button
            aria-pressed={props.isOn(id) ? 'true' : 'false'}
            onClick={() => props.onPick(id)}
          >
            {name}
          </button>
        )}
      </For>
    </div>
  );
}

function Option(props: {
  name: string;
  about: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li>
      <label>
        <span>
          {props.name}
          <span class="status">{props.about}</span>
        </span>
        <input
          class="switch"
          type="checkbox"
          role="switch"
          checked={props.checked}
          onChange={(event) => props.onChange(event.currentTarget.checked)}
        />
      </label>
    </li>
  );
}

function Configuration(props: { saved: Saved }) {
  const settings = () => props.saved.settings();
  const day = () => props.saved.day();
  const scoring = () => settings().scoring;
  const saveScore = (change: Partial<Scoring>) =>
    send('changeSettings', { scoring: { ...scoring(), ...change } });
  const isOn = (preset: Scoring) =>
    (Object.keys(preset) as (keyof Scoring)[]).every((key) => preset[key] === scoring()[key]);
  return (
    <div class="configuration">
      <section class="heading">
        <h2 id="preset">Difficulty preset</h2>
        <Segments
          labelledBy="preset"
          options={PRESET_BUTTONS}
          isOn={(id) => isOn(PRESETS[id])}
          onPick={(id) => saveScore(PRESETS[id])}
        />
      </section>

      <section>
        <div class="heading">
          <h2>Round & scoring</h2>
          <p>Minutes per answer</p>
        </div>
        <div class="scoring">
          <div class="titles" aria-hidden="true">
            <span>Question type</span>
            <span>Questions</span>
            <span>Correct</span>
            <span>Incorrect</span>
          </div>
          <For each={QUESTION_TYPES}>
            {({ name, count, right, wrong }) => (
              <div>
                <h3>{name}</h3>
                <span class="title" aria-hidden="true">
                  Questions
                </span>
                <Stepper
                  label={`${name} questions`}
                  value={settings()[count]}
                  max={MAX_QUESTIONS}
                  onSave={(value) => send('changeSettings', { [count]: value })}
                />
                <span class="title" aria-hidden="true">
                  Correct
                </span>
                <Stepper
                  label={`Minutes added per correct ${name.toLowerCase()} question`}
                  sign="+"
                  value={scoring()[right]}
                  max={MAX_POINTS}
                  onSave={(value) => saveScore({ [right]: value })}
                />
                <span class="title" aria-hidden="true">
                  Incorrect
                </span>
                <Stepper
                  label={`Minutes deducted per wrong ${name.toLowerCase()} question`}
                  sign="−"
                  value={scoring()[wrong]}
                  max={MAX_POINTS}
                  onSave={(value) => saveScore({ [wrong]: value })}
                />
              </div>
            )}
          </For>
          <div class="cap">
            <h3>Maximum time banked</h3>
            <Stepper
              label="Maximum minutes banked"
              unit="min"
              value={scoring().cap}
              min={1}
              max={MAX_CAP}
              step={5}
              onSave={(cap) => saveScore({ cap })}
            />
          </div>
        </div>
      </section>

      <PerfectRound saved={props.saved} />

      <section class="mix">
        <h2>Question mix</h2>
        <Show when={settings().choiceCount === 0 || settings().typedCount === 0}>
          <p>These only matter when a round has both types of questions.</p>
        </Show>
        <div>
          <h3 id="order">Order</h3>
          <Segments
            labelledBy="order"
            options={ORDERS}
            isOn={(id) => settings().order === id}
            onPick={(order) => send('changeSettings', { order })}
          />
        </div>
        <div>
          <h3 id="characters">Characters</h3>
          <Segments
            labelledBy="characters"
            options={[
              ['same', 'Same for both types'],
              ['separate', 'Separate for each'],
            ]}
            isOn={(id) => settings().sameKana === (id === 'same')}
            onPick={(id) => send('changeSettings', { sameKana: id === 'same' })}
          />
          <p class="status">
            {settings().sameKana
              ? 'You type the same characters you get as multiple choice.'
              : 'Each question picks its own. Missed and due ones still come first.'}
          </p>
        </div>
      </section>

      <section>
        <h2>Options</h2>
        <ul>
          <Option
            name="Daily free skip"
            about={
              settings().dailySkip && scoring().cap < SKIP_MINUTES
                ? `Needs a maximum time banked of ${SKIP_MINUTES} min or more.`
                : `Allow one ${SKIP_MINUTES}-minute pass each day.`
            }
            checked={settings().dailySkip}
            onChange={(dailySkip) => send('changeSettings', { dailySkip })}
          />
          <Option
            name="Skip animations"
            about="Hide the red circle and the “Just this once” animation."
            checked={settings().skipAnimations}
            onChange={(skipAnimations) => send('changeSettings', { skipAnimations })}
          />
          <Option
            name="Show accuracy"
            about="Show how well you know each column and word on the kana tabs."
            checked={settings().showAccuracy}
            onChange={(showAccuracy) => send('changeSettings', { showAccuracy })}
          />
        </ul>
      </section>

      <section>
        <h2>Today</h2>
        <ul>
          <li>
            <div>
              Banked time
              <span class="status">
                {day().balanceMs === 0 ? 'None' : timeLeft(day().balanceMs)}
              </span>
            </div>
            <button
              class="secondary"
              disabled={day().balanceMs === 0}
              onClick={() => send('resetBank')}
            >
              Reset banked time
            </button>
          </li>
          <li>
            <div>
              Free {SKIP_MINUTES} min skip
              <span class="status">
                {!settings().dailySkip
                  ? 'Turned off'
                  : day().skipUsed
                    ? 'Used today'
                    : 'Not used yet'}
              </span>
            </div>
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
    </div>
  );
}

function Options(props: { saved: Saved }) {
  // The tab lives in the address, so reloading keeps your place.
  const fromHash = OPEN_TABS.find((id) => `#${id}` === location.hash);
  // Without any sites nothing happens, so that's where to start.
  const first = props.saved.settings().sites.length === 0 ? 'sites' : 'hiragana';
  const [tab, setTab] = createSignal<TabId>(fromHash ?? first);
  function select(id: TabId) {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  }
  return (
    <>
      <header>
        <div class="scene" aria-hidden="true">
          <img src={night} alt="" />
          <svg class="gate" viewBox="0 0 640 400">
            <path fill="#c49a68" d="M271 329h98l38 44H233z" />
            <image href={gate} width="640" height="400" />
          </svg>
        </div>
        <p class="brand">
          <img src={icon} alt="" />
          Kana Toll
        </p>
        <Show when={props.saved.agreed()} fallback={<h1>Welcome</h1>}>
          <a class="local" href={PRIVACY} target="_blank">
            ✓ Saved locally
          </a>
          <h1>Settings</h1>
        </Show>
      </header>
      <Show when={props.saved.agreed()} fallback={<Welcome />}>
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
      </Show>
    </>
  );
}

render(() => <Options saved={saved} />, document.getElementById('app')!);
