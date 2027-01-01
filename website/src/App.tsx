import icon from '@/assets/icon.svg';
import { REPO } from './links';
import { Demo } from './sections/Demo';
import { Hero } from './sections/Hero';
import { Install } from './sections/Install';
import { Kana } from './sections/Kana';
import { Questions } from './sections/Questions';
import { Rates } from './sections/Rates';
import { Sites } from './sections/Sites';

export function App() {
  return (
    <>
      <header class="absolute inset-x-0 top-0 z-20">
        <div class="page-width flex h-20 items-center justify-between">
          <p class="flex items-center gap-3 text-xl font-bold">
            <img src={icon} alt="" width="32" height="32" />
            Kana Toll
          </p>
          <a class="underline-offset-4 hover:underline" href={REPO}>
            GitHub
          </a>
        </div>
      </header>
      <main>
        <Hero />
        <Demo />
        <Rates />
        <Kana />
        <Sites />
        <Questions />
        <Install />
      </main>
      <footer class="border-t border-line">
        <p class="page-width py-8 text-sm text-soft">
          Kana Toll is free software under the{' '}
          <a class="underline underline-offset-4 hover:text-ink" href={`${REPO}/blob/main/LICENSE`}>
            GNU General Public License v3.0
          </a>
          .{' '}
          <a class="underline underline-offset-4 hover:text-ink" href="./privacy">
            Privacy policy
          </a>
        </p>
      </footer>
    </>
  );
}
