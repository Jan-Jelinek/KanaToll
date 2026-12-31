import { WORDS } from './words';

export type Script = 'hiragana' | 'katakana';
type KanaGroup = 'basic' | 'dakuten' | 'combo';
export type Group = KanaGroup | 'words';

/** One thing to learn: a character, or a whole word. */
export interface Kana {
  /** The text itself doubles as its id. */
  id: string;
  /** Accepted answers. The first one is what we show. */
  romaji: string[];
  /** In English, for words only. */
  meaning?: string;
}

export interface Row {
  id: string;
  script: Script;
  group: Group;
  kana: Kana[];
}

// "character:answer/alternative", so that common keyboard spellings also count.
const HIRAGANA: Record<KanaGroup, string[]> = {
  basic: [
    'あ:a い:i う:u え:e お:o',
    'か:ka き:ki く:ku け:ke こ:ko',
    'さ:sa し:shi/si す:su せ:se そ:so',
    'た:ta ち:chi/ti つ:tsu/tu て:te と:to',
    'な:na に:ni ぬ:nu ね:ne の:no',
    'は:ha ひ:hi ふ:fu/hu へ:he ほ:ho',
    'ま:ma み:mi む:mu め:me も:mo',
    'や:ya ゆ:yu よ:yo',
    'ら:ra り:ri る:ru れ:re ろ:ro',
    'わ:wa を:wo/o',
    'ん:n/nn',
  ],
  dakuten: [
    'が:ga ぎ:gi ぐ:gu げ:ge ご:go',
    'ざ:za じ:ji/zi ず:zu ぜ:ze ぞ:zo',
    'だ:da ぢ:ji/di/zi づ:zu/du/dzu で:de ど:do',
    'ば:ba び:bi ぶ:bu べ:be ぼ:bo',
    'ぱ:pa ぴ:pi ぷ:pu ぺ:pe ぽ:po',
  ],
  combo: [
    'きゃ:kya きゅ:kyu きょ:kyo',
    'しゃ:sha/sya しゅ:shu/syu しょ:sho/syo',
    'ちゃ:cha/tya ちゅ:chu/tyu ちょ:cho/tyo',
    'にゃ:nya にゅ:nyu にょ:nyo',
    'ひゃ:hya ひゅ:hyu ひょ:hyo',
    'みゃ:mya みゅ:myu みょ:myo',
    'りゃ:rya りゅ:ryu りょ:ryo',
    'ぎゃ:gya ぎゅ:gyu ぎょ:gyo',
    'じゃ:ja/jya/zya じゅ:ju/jyu/zyu じょ:jo/jyo/zyo',
    'びゃ:bya びゅ:byu びょ:byo',
    'ぴゃ:pya ぴゅ:pyu ぴょ:pyo',
  ],
};

// Katakana sits exactly 0x60 code points after hiragana.
const shift = (text: string, by: number) =>
  [...text].map((c) => String.fromCodePoint(c.codePointAt(0)! + by)).join('');

function buildRows(script: Script): Row[] {
  return (Object.keys(HIRAGANA) as KanaGroup[]).flatMap((group) =>
    HIRAGANA[group].map((line) => {
      const kana = line.split(' ').map((entry) => {
        const [char, answers] = entry.split(':') as [string, string];
        return { id: script === 'katakana' ? shift(char, 0x60) : char, romaji: answers.split('/') };
      });
      return { id: `${script}-${kana[0]!.romaji[0]}-${group}`, script, group, kana };
    }),
  );
}

/** A script's words are a single row, so they are picked all at once. */
const wordRow = (script: Script): Row => ({
  id: `${script}-words`,
  script,
  group: 'words',
  kana: WORDS[script],
});

/** In teaching order. */
export const ROWS: Row[] = (['hiragana', 'katakana'] as const).flatMap((script) => [
  ...buildRows(script),
  wordRow(script),
]);
export const ROW_BY_ID = new Map(ROWS.map((row) => [row.id, row]));
export const KANA_BY_ID = new Map(ROWS.flatMap((row) => row.kana).map((k) => [k.id, k]));
const ROW_BY_KANA = new Map(ROWS.flatMap((row) => row.kana.map((k) => [k.id, row] as const)));

/** The order in which new characters are introduced. */
export const inTeachingOrder = (ids: string[]) =>
  [...KANA_BY_ID.keys()].filter((id) => ids.includes(id));

export const romajiOf = (id: string) => KANA_BY_ID.get(id)!.romaji[0]!;
export const meaningOf = (id: string) => KANA_BY_ID.get(id)!.meaning;
export const scriptOf = (id: string) => ROW_BY_KANA.get(id)!.script;

const toKatakana = (text: string) => text.replace(/[ぁ-ん]/g, (char) => shift(char, 0x60));
/** "geemu", "ge-mu" and "gemu" are all ways to write ゲーム. */
const shortenVowels = (romaji: string) => romaji.replace(/([aiueo])(?:\1|-)/g, '$1');

/** Whether this is how you read it. */
export function isCorrect(id: string, input: string): boolean {
  const answer = input.normalize('NFKC').trim().toLowerCase();
  if (KANA_BY_ID.get(id)!.romaji.includes(answer)) return true;
  if (id.includes('ー')) {
    const short = shortenVowels(answer);
    if (KANA_BY_ID.get(id)!.romaji.some((romaji) => shortenVowels(romaji) === short)) return true;
  }
  // With a Japanese keyboard on, typing "shi" produces し. That is the same answer.
  if (toKatakana(answer) === toKatakana(id)) return true;
  const typed = KANA_BY_ID.get(answer);
  return typed !== undefined && typed.romaji[0] === romajiOf(id);
}
