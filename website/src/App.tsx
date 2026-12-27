import { For } from 'solid-js';

// Placeholder content. The real copy and design come later.
const FEATURES = [
  'Lock X, YouTube, Instagram, Reddit, Facebook or any other site',
  'Lock just YouTube Shorts and keep regular videos open',
  'Answer hiragana and katakana questions to earn scrolling time',
  'Missed characters come back until you know them',
  'Works in Chrome and Firefox',
];

export function App() {
  return (
    <main>
      <h1>Kana Toll</h1>
      <p>Earn your scrolling time by learning Japanese.</p>
      <h2>Features</h2>
      <ul>
        <For each={FEATURES}>{(feature) => <li>{feature}</li>}</For>
      </ul>
    </main>
  );
}
