import { createSignal, For } from 'solid-js';
import { inTeachingOrder, ROWS, type Script } from '@/core/kana';
import { WORDS } from '@/core/words';
import { saved, send } from '../demo/store';

const SCRIPTS = [
  ['hiragana', 'Hiragana'],
  ['katakana', 'Katakana'],
] as const;

/** Where a character goes on the sheet, both counted from 1. ん has no vowel and goes first. */
const lettersOf = (script: Script) =>
  ROWS.filter((row) => row.script === script && row.group === 'basic').flatMap((row, line) =>
    row.kana.map(({ id, romaji }) => ({
      id,
      reading: romaji[0]!,
      line: line + 1,
      vowel: Math.max(0, 'aiueo'.indexOf(romaji[0]!.at(-1)!)) + 1,
    })),
  );

const countOf = (group: string) =>
  ROWS.filter((row) => row.script === 'hiragana' && row.group === group).flatMap((row) => row.kana)
    .length;

export function Kana() {
  const [script, setScript] = createSignal<Script>('hiragana');
  const picked = () => saved.settings().kana;
  function toggle(id: string) {
    const kana = picked().includes(id) ? picked().filter((k) => k !== id) : [...picked(), id];
    send('changeSettings', { kana: inTeachingOrder(kana) });
  }
  return (
    <section id="settings" class="bg-paper text-sumi [color-scheme:light]">
      <div class="page-width py-20 lg:py-28">
        <div class="grid gap-x-10 gap-y-4 lg:grid-cols-2 lg:items-end">
          <h2 class="text-[clamp(2rem,4vw,3rem)]">Ten characters to start, the rest when you’re ready</h2>
          <p class="text-[#46506a]">
            New characters are shown to you before you’re asked. The ones you miss come back first.
            Tap the sheet to choose what the lock screen above asks.
          </p>
        </div>
        <div class="mt-10 mb-4 flex gap-6" role="group" aria-label="Script">
          <For each={SCRIPTS}>
            {([id, name]) => (
              <button
                class={[
                  'min-h-11 border-b-3 text-lg font-bold',
                  script() === id ? 'border-[#2450b2]' : 'border-transparent text-[#566079]',
                ]}
                aria-pressed={script() === id ? 'true' : 'false'}
                onClick={() => setScript(id)}
              >
                {name}
              </button>
            )}
          </For>
        </div>
        <div class="sheet" role="group" aria-label="Characters">
          <For each={lettersOf(script())}>
            {({ id, reading, line, vowel }) => (
              <button
                style={{ '--line': line, '--vowel': vowel }}
                aria-pressed={picked().includes(id) ? 'true' : 'false'}
                aria-label={`${id}, ${reading}`}
                onClick={() => toggle(id)}
              >
                <span lang="ja">{id}</span>
                <small>{reading}</small>
              </button>
            )}
          </For>
        </div>
        <p class="mt-10 max-w-2xl">
          The extension also has {countOf('dakuten')} with dakuten, like が and ぱ, and{' '}
          {countOf('combo')} combinations, like きゃ. After those come whole words, where you’re
          asked how to read them and what they mean. Kanji are planned.
        </p>
        <ul class="mt-8 flex flex-wrap gap-x-7 gap-y-4" aria-label="Words">
          <For each={WORDS[script()]}>
            {({ id, meaning }) => (
              <li class="flex items-baseline gap-2">
                <span class="font-kana text-2xl font-semibold" lang="ja">
                  {id}
                </span>
                <span class="text-sm text-[#566079]">{meaning}</span>
              </li>
            )}
          </For>
        </ul>
      </div>
    </section>
  );
}
