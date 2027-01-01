# Kana Toll

A browser extension that makes you earn your scrolling time by answering Japanese kana questions. It locks Twitter/X by default, and you can add any other site in the settings.

- [`extension/`](extension) is the extension for Chrome and Firefox, built with WXT.
- [`website/`](website) is the page that shows it off, built with Vite and Tailwind CSS.

Both use Solid 2.0. Most examples online are for 1.x, so check `node_modules/solid-js/CHEATSHEET.md` first.

Run `npm install` once, here in the main folder. From here, `npm run build`, `npm run check` and `npm test` cover both projects. Add `-w extension` or `-w website` to pick one.

## Extension

```sh
npm run build -w extension          # Chrome
npm run build:firefox -w extension  # Firefox
```

- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `extension/.output/chrome-mv3`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on" and pick `extension/.output/firefox-mv2/manifest.json`. Firefox removes it when you quit.

After changing code, build again and reload the extension.

Inside `extension/`:

- `src/core` has all the rules (scoring, timer, question picking) as plain functions with no browser code.
- `src/entrypoints/background.ts` is the only place that changes saved data.
- `src/entrypoints/lock.content` is the lock screen and timer. `src/background/lock-script.ts` runs it on the sites you picked, and only those.
- `src/entrypoints/popup` and `options` are the toolbar popup and the settings page.
- `src/ui` has the quiz and other shared interface code.
- `tests` has the tests for the rules.

Nothing gets locked or saved until someone agrees on the welcome screen, which is what the settings page shows first. If you change what the extension saves or looks at, update these together, because the stores compare them:

- the welcome screen, `extension/src/entrypoints/options/Welcome.tsx`
- the privacy policy, `website/privacy.html`
- the answers for the store forms, [`docs/store-forms.md`](docs/store-forms.md)

## Website

```sh
npm run dev -w website
```

The page uses the extension's own code for the rates, the kana and the list of sites. Its demo is the real lock screen: `src/demo/store.ts` stands in for the extension's background script, and `vite.config.ts` connects the two. Change something in the extension, and the website follows.

Pushing changes to the website or to `extension/src` on `main` publishes it to GitHub Pages.

## License

Copyright (C) 2026 Jan Jelinek

Kana Toll is free software under the [GNU General Public License v3.0](LICENSE). You can use, change and share it, but if you share a version of it, that has to come with its source code under the same license.
