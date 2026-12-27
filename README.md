# Kana Toll

A browser extension that makes you earn your scrolling time by answering Japanese kana questions. It locks Twitter/X by default, and you can add any other site in the settings.

## Try it

```sh
npm install
npm run build          # Chrome
npm run build:firefox  # Firefox
```

- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `.output/chrome-mv3`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on" and pick `.output/firefox-mv2/manifest.json`. Firefox removes it when you quit.

After changing code, build again and reload the extension.

## How it works

- `src/core` has all the rules (scoring, timer, question picking) as plain functions with no browser code.
- `src/entrypoints/background.ts` is the only place that changes saved data.
- `src/entrypoints/lock.content` is the lock screen and timer. `src/background/lock-script.ts` runs it on the sites you picked, and only those.
- `src/entrypoints/popup` and `options` are the toolbar popup and the settings page.
- `src/ui` has the quiz and other shared interface code.

The UI uses Solid 2.0. Most examples online are for 1.x, so check `node_modules/solid-js/CHEATSHEET.md` first.

`npm test` runs the rule tests, and `npm run check` checks types.
