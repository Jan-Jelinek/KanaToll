import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths work both on github.io/KanaToll and on a custom domain.
  base: './',
  plugins: [solid(), tailwindcss()],
});
