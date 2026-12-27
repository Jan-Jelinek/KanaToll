import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { MINUTE, nextKind, ROUND_SIZE, roundValue, suggestRow, type Round, type Summary } from '@/core/engine';
import { isCorrect, romajiOf } from '@/core/kana';
import { send } from '@/core/messages';
import { PRESETS } from '@/core/settings';
import { minutes, rowName, timeLeft } from './format';
import type { Saved } from './saved';

type Screen =
  | { name: 'start' }
  | { name: 'intro'; index: number }
  | { name: 'question'; index: number }
  | { name: 'result'; summary: Summary };

interface Props {
  saved: Saved;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}

export function Quiz(props: Props) {
  const [screen, setScreen] = createSignal<Screen>({ name: 'start' });
  const [round, setRound] = createSignal<Round | null>(null);
  const [results, setResults] = createSignal<boolean[]>([]);
  const balance = () => props.saved.day().balanceMs;
  const nextValue = () => {
    const settings = props.saved.settings();
    return roundValue(settings, nextKind(settings, props.saved.followUp()), 0);
  };

  async function begin() {
    const { round } = await send('startRound');
    props.onBusy(true);
    setRound(round);
    setResults(round.results);
    setScreen(
      round.intro.length > 0
        ? { name: 'intro', index: 0 }
        : { name: 'question', index: round.results.length },
    );
  }

  async function advanceIntro(index: number) {
    if (index + 1 < round()!.intro.length) return setScreen({ name: 'intro', index: index + 1 });
    await send('finishIntro');
    setScreen({ name: 'question', index: results().length });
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
              return (
                <Start saved={props.saved} value={nextValue()} onBegin={begin} />
              );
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
                  value={nextValue()}
                  onAgain={begin}
                  onClose={props.onClose}
                />
              );
          }
        }}
      </Show>

      <Show when={balance() > 0 && screen().name !== 'result'}>
        <button class="link" onClick={() => props.onClose()}>
          Back to scrolling ({timeLeft(balance())} left)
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

function Start(props: { saved: Saved; value: number; onBegin: () => void }) {
  const day = () => props.saved.day();
  const preset = () => PRESETS[props.saved.settings().preset];
  return (
    <>
      <h1>
        {day().balanceMs > 0
          ? 'Add more time'
          : day().spentMs > 0
            ? 'Time’s up'
            : `Answer ${ROUND_SIZE} to start scrolling`}
      </h1>
      <p>
        <Show
          when={!props.saved.round()}
          fallback="You have a round in progress. Pick up where you left off."
        >
          A perfect round earns {minutes(props.value)}. Each miss takes off {preset().penalty} min.
        </Show>
      </p>
      <button class="primary" ref={focusOnMount()} onClick={() => props.onBegin()}>
        {props.saved.round() ? 'Continue round' : 'Start round'}
      </button>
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
    <div class={['tile', { pair: props.id.length > 1 }]} lang="ja">
      {props.id}
      <Show when={props.correct}>
        {/* Japanese teachers circle right answers in red. */}
        <svg class="maru" viewBox="0 0 100 100" aria-hidden="true">
          <path d="M52 8 C22 7 7 30 9 54 C11 80 32 93 54 91 C80 89 94 68 91 44 C88 22 70 8 46 11" />
        </svg>
      </Show>
    </div>
  );
}

function Intro(props: { id: string; onNext: () => void }) {
  return (
    <>
      <p class="eyebrow">New character</p>
      <Tile id={props.id} />
      <p class="reading">{romajiOf(props.id)}</p>
      <button class="primary" ref={focusOnMount()} onClick={() => props.onNext()}>
        Got it
      </button>
    </>
  );
}

function QuestionCard(props: {
  round: Round;
  index: number;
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
      if (isCorrect(question().id, value)) {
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
    setGraded({ value, correct: result.correct });
    props.onGraded(result.correct);
    if (result.correct) {
      phase = 'done';
      setTimeout(() => props.onNext(summary), 650);
    } else {
      phase = 'fixing';
      if (input) input.value = '';
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const option = question().options?.[Number(event.key) - 1];
    if (option && !event.ctrlKey && !event.metaKey && !event.altKey) submit(option);
  }

  return (
    <div class="question" tabindex="-1" ref={card} onKeyDown={onKeyDown}>
      <Tile id={question().id} correct={graded()?.correct} />
      <p class="verdict" aria-live="polite">
        <Show when={graded()} fallback="How do you read this?">
          <Show when={missed()} fallback="Correct">
            <span class="miss">
              It’s <strong>{romajiOf(question().id)}</strong>, not {graded()!.value.trim()}.
            </span>{' '}
            {question().options ? 'Pick' : 'Type'} it to continue.
          </Show>
        </Show>
      </p>
      <Show when={question().options} fallback={<Typed onSubmit={submit} inputRef={(el) => (input = el)} />}>
        {(options) => (
          <div class="options">
            <For each={options()}>
              {(option, i) => (
                <button
                  class={{
                    right: graded() !== null && isCorrect(question().id, option),
                    wrong: missed() && graded()!.value === option,
                  }}
                  onClick={() => submit(option)}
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
        maxlength="8"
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
  value: number;
  onAgain: () => void;
  onClose: () => void;
}) {
  const balance = () => props.saved.day().balanceMs;
  const cap = () => PRESETS[props.saved.settings().preset].cap;
  const full = () => balance() >= cap() * MINUTE;
  const suggestion = () => suggestRow(props.saved.settings(), props.saved.cards());
  let actions!: HTMLDivElement;
  onSettled(() => actions.querySelector('button')?.focus({ preventScroll: true }));
  return (
    <>
      <p class="eyebrow">{props.summary.correct} of {ROUND_SIZE} correct</p>
      <h1 class="earned">+{minutes(props.summary.creditedMs)}</h1>
      <Show when={props.summary.creditedMs < props.summary.earnedMs}>
        <p>You can save up to {cap()} min, so the rest didn’t fit.</p>
      </Show>
      <Show when={props.summary.missed.length > 0}>
        <ul class="missed" aria-label="Missed characters">
          <For each={props.summary.missed}>
            {(id) => (
              <li>
                <span lang="ja">{id}</span> {romajiOf(id)}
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
                send('setRows', { rows: [...props.saved.settings().rows, row().id] })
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
            Another round (up to {minutes(props.value)})
          </button>
        </Show>
      </div>
    </>
  );
}
