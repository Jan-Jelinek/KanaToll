import solid from '@solidjs/vite-plugin';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  // WXT's own Solid module still targets Solid 1.x, so use Solid's plugin directly.
  vite: () => ({ plugins: [solid()] }),
  manifest: ({ browser }) => ({
    name: 'Kana Toll',
    description: 'Earn your Twitter/X time by answering Japanese kana questions.',
    permissions: ['storage'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'kana-toll@tinkering.local',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
});
