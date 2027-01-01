import { resolve } from 'node:path';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const path = (relative: string) => resolve(import.meta.dirname, relative);

export default defineConfig({
  // Relative paths work both on github.io/KanaToll and on a custom domain.
  base: './',
  plugins: [solid(), tailwindcss()],
  resolve: {
    alias: [
      // The demo is the extension's real lock screen, talking to a stand-in for its background.
      { find: '@/core/messages', replacement: path('src/demo/store.ts') },
      { find: '@', replacement: path('../extension/src') },
    ].map(({ find, replacement }) => ({ find: new RegExp(`^${find}(?=/|$)`), replacement })),
  },
  // Leaves light-dark() alone, so the demo can be dark whatever the visitor's own theme is.
  build: {
    cssTarget: ['chrome123', 'firefox120', 'safari17.5'],
    rolldownOptions: { input: [path('index.html'), path('privacy.html')] },
  },
});
