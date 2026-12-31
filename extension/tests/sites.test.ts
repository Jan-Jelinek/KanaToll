import { describe, expect, it } from 'vitest';
import { initialState, restore } from '../src/core/engine';
import * as S from '../src/core/sites';

const NOON = new Date(2026, 11, 27, 12).getTime();
const site = (id: string): S.Site => ({ id });

describe('reading an address', () => {
  it.each([
    ['example.com', 'example.com'],
    ['  https://www.Example.com/some/page?x=1#y ', 'example.com'],
    ['http://example.com:8080', 'example.com'],
    ['news.ycombinator.com', 'news.ycombinator.com'],
    ['bbc.co.uk', 'bbc.co.uk'],
    ['日本.jp', 'xn--wgv71a.jp'],
    ['www.com', 'www.com'],
    ['twitter.com/home', 'x.com'],
    ['old.reddit.com', 'reddit.com'],
    ['music.youtube.com', 'music.youtube.com'],
    ['https://www.youtube.com/shorts/abc123', 'youtube.com/shorts'],
    ['youtube.com/watch?v=abc123', 'youtube.com'],
  ])('%s is %s', (input, domain) => expect(S.parseSite(input)).toBe(domain));
  it.each(['', 'reddit', 'not a site', 'localhost', '127.0.0.1', 'about:blank', 'file:///c:/x.txt', 'ftp://example.com', '*.com'])(
    'rejects "%s"',
    (input) => expect(S.parseSite(input)).toBeNull(),
  );
});

describe('what gets locked', () => {
  it('covers whole custom sites but only the scrolling parts of popular ones', () => {
    const sites = [site('youtube.com'), site('x.com'), site('example.com')];
    for (const host of ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'twitter.com', 'example.com', 'a.b.example.com']) {
      expect(S.sitesLocking(host, '/', sites), host).toHaveLength(1);
    }
    for (const host of ['music.youtube.com', 'ads.x.com', 'notexample.com', 'example.com.evil.org', 'reddit.com']) {
      expect(S.sitesLocking(host, '/', sites), host).toHaveLength(0);
    }
  });
  it('uses the same rule for the browser as for itself', () => {
    expect(S.matchesFor('youtube.com')).toEqual(['*://youtube.com/*', '*://www.youtube.com/*', '*://m.youtube.com/*']);
    expect(S.matchesFor('example.com')).toEqual(['*://*.example.com/*']);
    expect(S.originsFor('x.com')).toEqual(['*://*.x.com/*', '*://*.twitter.com/*']);
  });
});

describe('YouTube Shorts', () => {
  const at = (path: string, ids: string[]) =>
    S.sitesLocking('www.youtube.com', path, ids.map((id) => site(id))).length > 0;
  it('locks only Shorts on its own, and everything with YouTube', () => {
    for (const path of ['/shorts', '/shorts/', '/shorts/abc']) expect(at(path, ['youtube.com/shorts']), path).toBe(true);
    for (const path of ['/', '/watch', '/@someone/shorts', '/shortsighted']) {
      expect(at(path, ['youtube.com/shorts']), path).toBe(false);
      expect(at(path, ['youtube.com/shorts', 'youtube.com']), path).toBe(true);
    }
  });
  it('keeps access while either one still needs it', () => {
    const both = [site('youtube.com'), site('youtube.com/shorts')];
    expect(S.unusedOrigins(both, [both[1]!])).toEqual([]);
    expect(S.unusedOrigins(both, [site('music.youtube.com')])).toEqual([]);
    expect(S.unusedOrigins(both, [site('x.com')])).toEqual(['*://*.youtube.com/*']);
  });
});

describe('changing the list', () => {
  it('adds once, and removes right away', () => {
    const list = S.addSite([site('x.com')], 'example.com');
    expect(list).toEqual([site('x.com'), site('example.com')]);
    expect(S.addSite(list, 'x.com')).toEqual(list);
    expect(S.addSite(list, 'x.com')).not.toBe(list);
    expect(S.removeSite(list, 'x.com')).toEqual([site('example.com')]);
    expect(S.removeSite(list, 'reddit.com')).toEqual(list);
  });
  it('gives settings saved by the first version the default site', () => {
    const { sites, ...old } = initialState(NOON).settings;
    const state = restore({ settings: { ...old, choiceCount: 3 } as never }, NOON);
    expect(state.settings).toMatchObject({ choiceCount: 3, sites });
  });
  it('reads older lists, without the sites that were waiting to be removed', () => {
    const old = {
      sites: [
        { domain: 'reddit.com', addedOn: 'earlier', leaving: false },
        { id: 'x.com', addedOn: 'earlier', leaving: true },
      ],
    };
    expect(restore({ settings: old as never }, NOON).settings.sites).toEqual([site('reddit.com')]);
  });
});
