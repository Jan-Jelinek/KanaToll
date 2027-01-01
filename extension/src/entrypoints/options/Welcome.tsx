import { createSignal } from 'solid-js';
import { send } from '@/core/messages';

export const PRIVACY = 'https://kanatoll.com/privacy';

/**
 * Shown until you agree. The stores want this said here, and not only in the privacy policy.
 * Whatever changes about the data has to change here, in the policy (website/privacy.html) and in
 * the store forms (docs/store-forms.md).
 */
export function Welcome() {
  const [failed, setFailed] = createSignal(false);
  const remove = () =>
    browser.management
      .uninstallSelf({ showConfirmDialog: true })
      // Also lands here when you change your mind in the browser's own question.
      .catch(() => setFailed(true));
  return (
    <div class="welcome">
      <p class="lead">
        Kana Toll locks the sites you choose until you earn time by answering Japanese questions. X
        / Twitter is the first one on the list, and you can change that in a moment.
      </p>
      <p>For that it uses a little information, and all of it stays in this browser.</p>
      <section>
        <h2>What it saves</h2>
        <ul>
          <li>Your settings, including the sites you lock</li>
          <li>Today’s time and number of answers</li>
          <li>How well you know each character</li>
        </ul>
      </section>
      <section>
        <h2>What it checks on locked sites, without saving it</h2>
        <ul>
          <li>The page’s address, to know if that page should be locked</li>
          <li>Whether you’re in the middle of writing something, so you can finish it</li>
        </ul>
      </section>
      <p>
        Nothing is sent to us or to anyone else, and removing Kana Toll deletes it all.{' '}
        <a class="link" href={PRIVACY} target="_blank">
          Privacy policy
        </a>
      </p>
      <div class="answers">
        <button class="primary" onClick={() => send('agree')}>
          Agree and start
        </button>
        <button class="secondary" onClick={remove}>
          No thanks, remove it
        </button>
      </div>
      <p role="status">
        {failed() && 'Kana Toll is still installed, but it won’t lock or save anything.'}
      </p>
    </div>
  );
}
