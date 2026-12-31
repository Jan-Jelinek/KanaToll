import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import {
  answerTo,
  asksMeaning,
  canSkip,
  canStart,
  canStudy,
  isRight,
  MIN_KANA,
  MINUTE,
  perfectRound,
  SKIP_MINUTES,
  suggestRow,
  type Round,
  type Summary,
} from '@/core/engine';
import { inTeachingOrder, meaningOf, romajiOf } from '@/core/kana';
import icon from '@/assets/icon.svg?raw';
import { send } from '@/core/messages';
import { minutes, rowName, selectedCount, timeLeft } from './format';
import type { Saved } from './saved';

type Screen =
  | { name: 'start' }
  | { name: 'intro'; index: number }
  | { name: 'question'; index: number }
  | { name: 'result'; summary: Summary };

interface Props {
  saved: Saved;
  onBusy: (busy: boolean) => void;
  onSkip: () => void;
  onClose: () => void;
}

export function Quiz(props: Props) {
  const [screen, setScreen] = createSignal<Screen>({ name: 'start' });
  const [round, setRound] = createSignal<Round | null>(null);
  const [results, setResults] = createSignal<boolean[]>([]);
  const balance = () => props.saved.day().balanceMs;
  async function begin() {
    const { round } = await send('startRound');
    if (!round) return restart();
    props.onBusy(true);
    setRound(round);
    setResults([]);
    setScreen({ name: round.intro.length > 0 ? 'intro' : 'question', index: 0 });
  }

  function advanceIntro(index: number) {
    const isLast = index + 1 === round()!.intro.length;
    setScreen(isLast ? { name: 'question', index: 0 } : { name: 'intro', index: index + 1 });
  }

  function restart() {
    props.onBusy(false);
    setScreen({ name: 'start' });
  }

  function finishQuestion(index: number, summary: Summary | null) {
    if (!summary) return setScreen({ name: 'question', index: index + 1 });
    props.onBusy(false);
    setScreen({ name: 'result', summary });
  }

  return (
    <div class="quiz">
      <Show when={screen().name === 'question' || screen().name === 'intro'}>
        <Progress total={round()!.questions.length} results={results()} />
      </Show>

      <Show when={screen()} keyed>
        {(current) => {
          switch (current.name) {
            case 'start':
              return <Start saved={props.saved} onBegin={begin} onSkip={() => props.onSkip()} />;
            case 'intro':
              return (
                <Intro
                  id={round()!.intro[current.index]!}
                  onNext={() => advanceIntro(current.index)}
                />
              );
            case 'question':
              return (
                <QuestionCard
                  round={round()!}
                  index={current.index}
                  skipAnimations={props.saved.settings().skipAnimations}
                  onGraded={(correct) => setResults((all) => [...all, correct])}
                  onStale={restart}
                  onNext={(summary) => finishQuestion(current.index, summary)}
                />
              );
            case 'result':
              return (
                <Result
                  saved={props.saved}
                  summary={current.summary}
                  onAgain={begin}
                  onClose={props.onClose}
                />
              );
          }
        }}
      </Show>

      <Show when={balance() > 0 && screen().name !== 'result'}>
        <button class="link" onClick={() => props.onClose()}>
          Back to scrolling
        </button>
      </Show>
    </div>
  );
}

/** Focuses an element once it is on the page, so Enter and typing work right away. */
function focusOnMount() {
  let el: HTMLElement | undefined;
  onSettled(() => el?.focus({ preventScroll: true }));
  return (node: HTMLElement) => {
    el = node;
  };
}

function Start(props: { saved: Saved; onBegin: () => void; onSkip: () => void }) {
  // Rounded up, so it only says 0 when there really is nothing left.
  const left = () => Math.ceil(props.saved.day().balanceMs / MINUTE);
  const selected = () => props.saved.settings().kana;
  const isReady = () => canStart(props.saved.settings());
  let start!: HTMLButtonElement;
  let settings!: HTMLButtonElement;
  // Enter does the useful thing, also when you come back from picking something in the settings.
  createEffect(isReady, (ready) => (ready ? start : settings).focus({ preventScroll: true }));
  return (
    <>
      <h1 class="brand">
        <span class="icon" aria-hidden="true" innerHTML={icon} />
        Kana Toll
      </h1>
      <p class="remaining">
        You have {left()} {left() === 1 ? 'minute' : 'minutes'} remaining.
      </p>
      <button class="primary" ref={start} disabled={!isReady()} onClick={() => props.onBegin()}>
        Start round
      </button>
      <Show when={!isReady()}>
        <p>
          {canStudy(selected())
            ? 'Add some questions per round in the settings to start.'
            : `Select at least ${MIN_KANA} characters in the settings to start.`}
        </p>
      </Show>
      <ul class="selected" aria-label="What you’re studying">
        <li>Hiragana {selectedCount('hiragana', selected())}</li>
        <li>Katakana {selectedCount('katakana', selected())}</li>
        <Show when={selected().some(meaningOf)}>
          <li>Words {selectedCount('both', selected(), 'words')}</li>
        </Show>
      </ul>
      <button class="link" ref={settings} onClick={() => send('openSettings')}>
        Change settings
      </button>
      <Show when={canSkip({ day: props.saved.day(), settings: props.saved.settings() })}>
        <button class="skip" onClick={() => props.onSkip()}>
          Use free {SKIP_MINUTES} min skip
        </button>
      </Show>
    </>
  );
}

function Progress(props: { total: number; results: boolean[] }) {
  const label = () => `Question ${Math.min(props.results.length + 1, props.total)} of ${props.total}`;
  return (
    <div class="progress" role="img" aria-label={label()}>
      <For each={Array.from({ length: props.total }, (_, i) => props.results[i])} keyed={false}>
        {(result) => (
          <span class={{ right: result() === true, wrong: result() === false }}>
            {result() === undefined ? '' : result() ? '○' : '✕'}
          </span>
        )}
      </For>
    </div>
  );
}

function Tile(props: { id: string; correct?: boolean }) {
  return (
    <div
      class={['tile', meaningOf(props.id) ? 'word' : { pair: props.id.length > 1 }]}
      lang="ja"
    >
      {props.id}
      <Show when={props.correct}>
        {/* Japanese teachers circle right answers in red. */}
        <svg class="maru" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M52 8 C22 7 7 30 9 54 C11 80 32 93 54 91 C80 89 94 68 91 44 C88 22 70 8 46 11" />
        </svg>
      </Show>
    </div>
  );
}

function Intro(props: { id: string; onNext: () => void }) {
  return (
    <>
      <p class="eyebrow">New {meaningOf(props.id) ? 'word' : 'character'}</p>
      <Tile id={props.id} />
      <p class="reading">{romajiOf(props.id)}</p>
      <Show when={meaningOf(props.id)}>
        <p class="meaning">{meaningOf(props.id)}</p>
      </Show>
      <button class="primary" ref={focusOnMount()} onClick={() => props.onNext()}>
        Got it
      </button>
    </>
  );
}

function QuestionCard(props: {
  round: Round;
  index: number;
  skipAnimations: boolean;
  onGraded: (correct: boolean) => void;
  onStale: () => void;
  onNext: (summary: Summary | null) => void;
}) {
  const question = createMemo(() => props.round.questions[props.index]!);
  const [graded, setGraded] = createSignal<{ value: string; correct: boolean } | null>(null);
  const missed = () => graded()?.correct === false;
  let card!: HTMLDivElement;
  let input: HTMLInputElement | undefined;
  onSettled(() => (input ?? card).focus({ preventScroll: true }));
  let summary: Summary | null = null;
  let phase: 'asking' | 'waiting' | 'fixing' | 'done' = 'asking';

  async function submit(value: string) {
    if (value.trim() === '') return;
    if (phase === 'fixing') {
      // After a miss, giving the right answer is what moves you on.
      if (isRight(question(), value)) {
        phase = 'done';
        props.onNext(summary);
      } else if (input) {
        input.select();
      }
      return;
    }
    if (phase !== 'asking') return;
    phase = 'waiting';
    const result = await send('answer', { roundId: props.round.id, index: props.index, value });
    if (!result || result.stale) return props.onStale();
    summary = result.summary;
    props.onGraded(result.correct);
    if (result.correct && props.skipAnimations) {
      phase = 'done';
      return props.onNext(summary);
    }
    setGraded({ value, correct: result.correct });
    if (result.correct) {
      phase = 'done';
      setTimeout(() => props.onNext(summary), 350);
    } else {
      phase = 'fixing';
      if (input) input.value = '';
    }
  }

  // Holding a key or double-clicking must not answer the next question too.
  function onKeyDown(event: KeyboardEvent) {
    // Readings have no digits. The one that picked an option could end up in the next text field.
    const isPlain = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (isPlain && /^\d$/.test(event.key)) event.preventDefault();
    if (event.repeat) return;
    const option = question().options?.[Number(event.key) - 1];
    if (option && isPlain) submit(option);
  }

  return (
    <div class="question" tabindex="-1" ref={card} onKeyDown={onKeyDown}>
      <Tile id={question().id} correct={graded()?.correct} />
      <p class="verdict" aria-live="polite">
        <Show
          when={graded()}
          fallback={asksMeaning(question()) ? 'What does this mean?' : 'How do you read this?'}
        >
          <Show when={missed()} fallback="Correct">
            <span class="miss">
              It {asksMeaning(question()) ? 'means' : 'reads'}{' '}
              <strong>{answerTo(question())}</strong>, not {graded()!.value.trim()}.
            </span>{' '}
            {question().options ? 'Pick' : 'Type'} it to continue.
          </Show>
        </Show>
      </p>
      <Show when={question().options} fallback={<Typed onSubmit={submit} inputRef={(el) => (input = el)} />}>
        {(options) => (
          <div class={['options', { meanings: asksMeaning(question()) }]}>
            <For each={options()}>
              {(option, i) => (
                <button
                  class={{
                    right: graded() !== null && isRight(question(), option),
                    wrong: missed() && graded()!.value === option,
                  }}
                  onClick={(event) => event.detail < 2 && submit(option)}
                >
                  <kbd>{i() + 1}</kbd>
                  {option}
                </button>
              )}
            </For>
          </div>
        )}
      </Show>
    </div>
  );
}

function Typed(props: {
  onSubmit: (value: string) => void;
  inputRef: (el: HTMLInputElement) => void;
}) {
  let input!: HTMLInputElement;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit(input.value);
      }}
    >
      <input
        ref={(el) => {
          input = el;
          props.inputRef(el);
        }}
        type="text"
        aria-label="Reading in romaji"
        placeholder="romaji"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck={false}
        maxlength="20"
      />
      <button class="primary" type="submit">
        Check
      </button>
    </form>
  );
}

function Result(props: {
  saved: Saved;
  summary: Summary;
  onAgain: () => void;
  onClose: () => void;
}) {
  const balance = () => props.saved.day().balanceMs;
  const cap = () => props.saved.settings().scoring.cap;
  const full = () => balance() >= cap() * MINUTE;
  const suggestion = () => suggestRow(props.saved.settings(), props.saved.cards());
  let actions!: HTMLDivElement;
  onSettled(() => actions.querySelector('button')?.focus({ preventScroll: true }));
  return (
    <>
      <p class="eyebrow">{props.summary.correct} of {props.summary.total} correct</p>
      <h1 class="earned">+{minutes(props.summary.creditedMs)}</h1>
      <Show when={props.summary.creditedMs < props.summary.earnedMs}>
        <p>You can bank up to {cap()} min, so the rest didn’t fit.</p>
      </Show>
      <Show when={props.summary.missed.length > 0}>
        <ul class="missed" aria-label="Missed characters">
          <For each={props.summary.missed}>
            {(id) => (
              <li>
                <span lang="ja">{id}</span> {romajiOf(id)}
                {meaningOf(id) && `, ${meaningOf(id)}`}
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={suggestion()}>
        {(row) => (
          <p class="suggestion">
            You’ve got these columns down.{' '}
            <button
              class="link"
              onClick={() =>
                send('changeSettings', {
                  kana: inTeachingOrder([
                    ...props.saved.settings().kana,
                    ...row().kana.map((k) => k.id),
                  ]),
                })
              }
            >
              Add {rowName(row())} ({row().kana.map((k) => k.id).join(' ')})
            </button>
          </p>
        )}
      </Show>
      <div class="actions" ref={actions}>
        <Show when={balance() > 0}>
          <button class="primary" onClick={() => props.onClose()}>
            Scroll for {timeLeft(balance())}
          </button>
        </Show>
        <Show when={!full()}>
          <button
            class={balance() > 0 ? 'secondary' : 'primary'}
            onClick={() => props.onAgain()}
          >
            Another round (up to {minutes(perfectRound(props.saved.settings()))})
          </button>
        </Show>
      </div>
    </>
  );
}
