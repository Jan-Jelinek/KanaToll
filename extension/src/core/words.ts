import type { Kana, Script } from './kana';

// "word:reading/alternative:meaning". Meanings in a list must differ, because they are the options.
const HIRAGANA = `
はい:hai:yes
いいえ:iie:no
これ:kore:this
それ:sore:that
ここ:koko:here
どこ:doko:where
いつ:itsu/itu:when
なぜ:naze:why
どう:dou:how
いくら:ikura:how much
みんな:minna:everyone
いつも:itsumo/itumo:always
まだ:mada:still
すぐ:sugu:right away
とても:totemo:very
すごい:sugoi:amazing
かわいい:kawaii:cute
おいしい:oishii/oisii:delicious
もっと:motto:more
ゆっくり:yukkuri:slowly
ちょっと:chotto/tyotto:a little
おはよう:ohayou/ohayo:good morning
おやすみ:oyasumi:good night
ありがとう:arigatou/arigato:thank you
ごめんなさい:gomennasai/gomen nasai:I’m sorry
`;

// Shorter spellings of ー, like "gemu" for ゲーム, are accepted without listing them here.
const KATAKANA = `
パン:pan:bread
バス:basu:bus
ドア:doa:door
ペン:pen:pen
ピザ:piza:pizza
カメラ:kamera:camera
ホテル:hoteru:hotel
テレビ:terebi:TV
スマホ:sumaho:smartphone
コンビニ:konbini:convenience store
レストラン:resutoran:restaurant
ゲーム:geemu:game
ケーキ:keeki:cake
スーパー:suupaa:supermarket
コーヒー:koohii:coffee
タクシー:takushii/takusii:taxi
カップ:kappu:cup
ベッド:beddo:bed
チケット:chiketto/tiketto:ticket
リュック:ryukku:backpack
シャツ:shatsu/syatu:shirt
ジュース:juusu/zyuusu:juice
チョコレート:chokoreeto/tyokoreeto:chocolate
フォーク:fooku:fork
パーティー:paatii:party
`;

const parse = (list: string): Kana[] =>
  list
    .trim()
    .split('\n')
    .map((line) => {
      const [id, romaji, meaning] = line.split(':') as [string, string, string];
      return { id, romaji: romaji.split('/'), meaning };
    });

export const WORDS: Record<Script, Kana[]> = {
  hiragana: parse(HIRAGANA),
  katakana: parse(KATAKANA),
};
