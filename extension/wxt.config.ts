import solid from '@solidjs/vite-plugin';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  // Makes every PNG size from the one SVG, because Chrome doesn't accept SVG icons.
  modules: ['@wxt-dev/auto-icons'],
  autoIcons: { baseIconPath: 'assets/icon.svg' },
  // WXT's own Solid module still targets Solid 1.x, so use Solid's plugin directly.
  vite: () => ({ plugins: [solid()] }),
  manifest: ({ browser }) => ({
    name: 'Kana Toll',
    description: 'Earn your scrolling time by answering Japanese kana questions.',
    permissions: ['storage', 'scripting'],
    // On by default. Every other site is requested when it gets added in the settings.
    host_permissions: ['*://*.x.com/*', '*://*.twitter.com/*'],
    ...(browser === 'firefox'
      ? { optional_permissions: ['*://*/*'] }
      : { optional_host_permissions: ['*://*/*'] }),
    ...(browser === 'firefox' && {
      // Mozilla doesn't allow saving anything from private windows, and we do save your time.
      incognito: 'not_allowed',
      browser_specific_settings: {
        gecko: {
          // Can't be changed any more once it's published.
          id: 'extension@kanatoll.com',
          // This is about what leaves the browser, and nothing does.
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
});
