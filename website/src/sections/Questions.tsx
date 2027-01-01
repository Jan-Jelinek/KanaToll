import { SKIP_MINUTES } from '@/core/engine';
import mons from '../assets/mons.svg';

export function Questions() {
  return (
    <section
      id="questions"
      class="page-width grid gap-x-20 gap-y-8 pt-4 pb-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:grid-rows-[auto_1fr] lg:pb-28"
    >
      <h2 class="text-[clamp(2rem,4vw,3rem)]">Questions</h2>
      <dl class="lg:row-span-2 [&_dd]:mt-2 [&_dd]:max-w-2xl [&_dd]:text-soft [&_dt]:text-xl [&_dt]:font-bold [&>div]:border-t [&>div]:border-line [&>div]:py-7">
        <div>
          <dt>Can I start as a complete beginner?</dt>
          <dd>
            Yes. Start with the five vowels <Kana>あ</Kana>, <Kana>い</Kana>, <Kana>う</Kana>,{' '}
            <Kana>え</Kana> and <Kana>お</Kana> in Hiragana settings. Set typed questions to 0 so
            it’s all multiple choice, then add more columns as you learn.
          </dd>
        </div>
        <div>
          <dt>What if I need a site right away?</dt>
          <dd>
            Use the free {SKIP_MINUTES}-minute skip once per day. You can turn it off under
            Configuration.
          </dd>
        </div>
        <div>
          <dt>Can I change the rewards?</dt>
          <dd>
            Yes. Set the question count, rewards and penalties for each question type, plus a maximum
            balance. The demo uses a short sample round.
          </dd>
        </div>
        <div>
          <dt>Is Kana Toll free?</dt>
          <dd>
            Yes. Kana Toll is a free, open-source browser extension. You can{' '}
            <a class="text-ink underline underline-offset-4 hover:text-moon" href="#try">
              try the demo here
            </a>{' '}
            without installing anything. It won’t change your browser settings or block any sites.
          </dd>
        </div>
      </dl>
      <img
        src={mons}
        alt=""
        width="249"
        height="386"
        loading="lazy"
        class="w-62 self-end justify-self-center lg:col-start-1 lg:row-start-2"
      />
    </section>
  );
}

function Kana(props: { children: string }) {
  return (
    <span class="font-kana text-lg leading-none font-semibold text-ink" lang="ja">
      {props.children}
    </span>
  );
}
