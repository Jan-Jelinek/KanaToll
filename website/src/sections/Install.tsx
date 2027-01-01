import { Gate } from '../Gate';
import { REPO } from '../links';

const BUILD = `git clone ${REPO}.git
cd KanaToll
npm install
npm run build -w extension
npm run build:firefox -w extension`;

export function Install() {
  return (
    <section
      id="install"
      class="relative overflow-hidden bg-linear-to-b from-night via-[#1c2c3c] via-70% to-night"
    >
      <div class="page-width pt-20 lg:pt-28">
        <h2 class="text-[clamp(2rem,4vw,3rem)]">Install it</h2>
        <p class="mt-4 max-w-2xl text-soft">
          Kana Toll isn’t in the browser stores yet, so for now you build it yourself. You need Git
          and Node.js.
        </p>
        <div class="mt-10 grid gap-x-10 gap-y-8 lg:grid-cols-2">
          <pre
            class="overflow-x-auto rounded-lg border border-line bg-[#0b0e14] p-6 leading-8"
            tabindex="0"
          >
            <code>{BUILD}</code>
          </pre>
          <dl class="space-y-5">
            <div>
              <dt class="font-bold">Chrome and Edge</dt>
              <dd class="mt-1 text-soft">
                Open <code>chrome://extensions</code>, turn on Developer mode, click “Load unpacked”
                and pick <code>extension/.output/chrome-mv3</code>.
              </dd>
            </div>
            <div>
              <dt class="font-bold">Firefox</dt>
              <dd class="mt-1 text-soft">
                Open <code>about:debugging#/runtime/this-firefox</code>, click “Load Temporary
                Add-on” and pick <code>extension/.output/firefox-mv2/manifest.json</code>. Firefox
                removes it when you quit.
              </dd>
            </div>
          </dl>
        </div>
        <a class="button-main mt-10" href={REPO}>
          View on GitHub
        </a>
      </div>

      <div class="page-width mt-24 flex flex-col items-center lg:mt-32">
        <Gate open class="w-[min(80vw,26rem)]" />
        <p class="relative z-10 mt-10 max-w-xl pb-16 text-center text-soft">
          The gate is modelled on Hakone’s <i>sekisho</i> (<span lang="ja">関所</span>), a checkpoint
          on the old road between Edo and Kyoto. The guards there wanted to see your papers. This one
          only wants to know your kana.
        </p>
      </div>
    </section>
  );
}
