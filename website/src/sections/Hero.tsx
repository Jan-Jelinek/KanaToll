import { createSignal, For, Show } from 'solid-js';
import { isCorrect, ROWS, romajiOf } from '@/core/kana';
import { PRESETS } from '@/core/settings';
import { Gate } from '../Gate';

const LETTERS = ROWS.filter((row) => row.script === 'hiragana' && row.group === 'basic')
  .flatMap((row) => row.kana)
  .map((kana) => kana.id);

interface Question {
  id: string;
  options: string[];
}

const FIRST: Question = { id: 'し', options: ['tsu', 'shi', 'ku', 'mo'] };

const shuffled = <T,>(items: T[]) =>
  items
    .map((item) => [Math.random(), item] as const)
    .sort(([a], [b]) => a - b)
    .map(([, item]) => item);

function nextQuestion(previous: string): Question {
  const [id, ...others] = shuffled(LETTERS.filter((letter) => letter !== previous));
  return { id: id!, options: shuffled([id!, ...others.slice(0, 3)]).map(romajiOf) };
}

export function Hero() {
  const [question, setQuestion] = createSignal(FIRST);
  const [missed, setMissed] = createSignal<string | null>(null);
  const [passed, setPassed] = createSignal(false);

  function pick(option: string) {
    if (isCorrect(question().id, option)) setPassed(true);
    else setMissed(option);
  }

  function close() {
    setPassed(false);
    setMissed(null);
    setQuestion(nextQuestion(question().id));
  }

  return (
    <section class="relative overflow-hidden bg-linear-to-b from-[#0b1018] via-[#1c2c3c] via-60% to-night">
      <div class="page-width grid grid-cols-[minmax(0,1fr)] items-center gap-y-12 pt-28 pb-14 lg:min-h-[min(100svh,860px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-x-10 lg:pt-20 lg:pb-8">
        <div class="relative z-10">
          <h1 class="text-[clamp(2.6rem,5vw,4rem)]">Pay for your scrolling in Japanese</h1>
          <p class="mt-6 max-w-[34rem] text-lg text-[#cbd4e4]">
            Kana Toll locks YouTube, Reddit or any other site until you answer a round of hiragana and
            katakana. Right answers earn you minutes. Wrong ones take some
            back.
          </p>
          <div class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a class="button-main" href="#install">
              Get Kana Toll
            </a>
            <a class="underline underline-offset-4 hover:text-moon" href="#try">
              Try the lock screen
            </a>
          </div>
          <p class="mt-6 text-sm text-soft">Free and <a href="https://github.com/Jan-Jelinek/KanaToll" class="underline" target="_blank">open source</a>, for Chrome, Edge and Firefox.</p>
        </div>

        <div class="flex flex-col items-center">
          <Gate open={passed()} class="w-[min(150vw,34rem)] lg:mt-8 lg:w-full">
            <div class="toll" lang="ja">
              {question().id}
              <Show when={passed()}>
                <svg class="maru" viewBox="0 0 100 100" aria-hidden="true">
                  <path d="M52 8 C22 7 7 30 9 54 C11 80 32 93 54 91 C80 89 94 68 91 44 C88 22 70 8 46 11" />
                </svg>
              </Show>
            </div>
          </Gate>

          <div class="relative z-10 grid min-h-32 w-full max-w-[27rem] content-start justify-items-center gap-3 text-center">
            <p aria-live="polite">
              <Show
                when={passed()}
                fallback={
                  <Show when={missed()} fallback="How do you read this?">
                    <span class="text-red">
                      It reads <strong>{romajiOf(question().id)}</strong>, not {missed()}.
                    </span>{' '}
                    Pick it to continue.
                  </Show>
                }
              >
                {missed()
                  ? 'Open. You’ll know it next time.'
                  : `That’s ${PRESETS.regular.choiceRight} minutes earned. Go on through.`}
              </Show>
            </p>
            <Show
              when={!passed()}
              fallback={
                <button
                  class="min-h-12 rounded-md border border-[#8f7457] bg-night/60 px-6 hover:border-moon"
                  onClick={close}
                >
                  Close the gate and ask another
                </button>
              }
            >
              <div class="grid w-full grid-cols-4 gap-2">
                <For each={question().options}>
                  {(option) => (
                    <button
                      class={[
                        'min-h-14 rounded-md border bg-[#171c26] text-xl font-bold hover:border-moon',
                        missed() === option ? 'border-red text-red line-through' : 'border-line',
                      ]}
                      onClick={() => pick(option)}
                    >
                      {option}
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}
