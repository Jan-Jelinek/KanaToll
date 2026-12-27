export interface Site {
  /** A domain, or the id of one of the popular sites below. */
  id: string;
  /** Day key, so a site added by mistake can be removed the same day. */
  addedOn: string;
  /** Unlocks when the next day starts. */
  leaving: boolean;
}

interface PresetSite {
  /** Also works as an address. */
  id: string;
  name: string;
  domains: string[];
  /** Only the parts you scroll, so that music.youtube.com or ads.x.com stay open. */
  subdomains: string[];
  /** Locks just this part of the site. */
  path?: string;
  /** The preset that already covers this one. */
  partOf?: string;
}

const YOUTUBE = { domains: ['youtube.com'], subdomains: ['www', 'm'] };

export const PRESET_SITES: PresetSite[] = [
  { id: 'youtube.com', name: 'YouTube', ...YOUTUBE },
  {
    id: 'youtube.com/shorts',
    name: 'YouTube Shorts',
    ...YOUTUBE,
    path: '/shorts',
    partOf: 'youtube.com',
  },
  {
    id: 'x.com',
    name: 'X / Twitter',
    domains: ['x.com', 'twitter.com'],
    subdomains: ['www', 'mobile'],
  },
  { id: 'instagram.com', name: 'Instagram', domains: ['instagram.com'], subdomains: ['www'] },
  {
    id: 'reddit.com',
    name: 'Reddit',
    domains: ['reddit.com'],
    subdomains: ['www', 'old', 'new', 'sh'],
  },
  {
    id: 'facebook.com',
    name: 'Facebook',
    domains: ['facebook.com'],
    subdomains: ['www', 'm', 'web'],
  },
];

export const presetFor = (id: string) => PRESET_SITES.find((preset) => preset.id === id);
const domainsOf = (id: string) => presetFor(id)?.domains ?? [id];
const presetHosts = (preset: PresetSite) =>
  preset.domains.flatMap((d) => [d, ...preset.subdomains.map((sub) => `${sub}.${d}`)]);
const isInPath = (preset: PresetSite, path: string) =>
  !preset.path || path === preset.path || path.startsWith(`${preset.path}/`);

/**
 * Where the lock screen gets loaded. A custom site includes all of its subdomains. For part of a
 * site this is still the whole site, because YouTube opens Shorts without loading a new page.
 */
export function matchesFor(id: string): string[] {
  const preset = presetFor(id);
  return preset ? presetHosts(preset).map((host) => `*://${host}/*`) : [`*://*.${id}/*`];
}

const originOf = (domain: string) => `*://*.${domain}/*`;
/** What we ask the browser for. Whole domains, because that makes for one short question. */
export const originsFor = (id: string) => domainsOf(id).map(originOf);

/** Access we can give back, because nothing left on the list relies on it. */
export function unusedOrigins(before: Site[], after: Site[]): string[] {
  const needed = after.flatMap((site) => domainsOf(site.id));
  return [...new Set(before.flatMap((site) => domainsOf(site.id)))]
    .filter((domain) => !needed.some((d) => d === domain || d.endsWith(`.${domain}`)))
    .map(originOf);
}

/** The entries on the list that lock this page. */
export function sitesLocking(host: string, path: string, sites: Site[]): Site[] {
  return sites.filter(({ id }) => {
    const preset = presetFor(id);
    return preset
      ? presetHosts(preset).includes(host) && isInPath(preset, path)
      : host === id || host.endsWith(`.${id}`);
  });
}

/** Turns whatever was typed or pasted into a site id, or null if it isn't a web address. */
export function parseSite(input: string): string | null {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/\.$/, '');
  if (!/^https?:$/.test(url.protocol) || !/^([a-z\d_-]+\.)+[a-z][a-z\d-]+$/.test(host)) return null;
  const presets = PRESET_SITES.filter(
    (preset) => presetHosts(preset).includes(host) && isInPath(preset, url.pathname),
  );
  const preset = presets.find((p) => p.path) ?? presets[0];
  return preset ? preset.id : host.replace(/^www\.(?=.+\.)/, '');
}

export function addSite(sites: Site[], id: string, today: string): Site[] {
  return sites.some((site) => site.id === id)
    ? sites.map((site) => (site.id === id ? { ...site, leaving: false } : site))
    : [...sites, { id, addedOn: today, leaving: false }];
}

/** Unlocking a site waits for the next day, unless it was only added today. */
export function removeSite(sites: Site[], id: string, today: string, fresh: boolean): Site[] {
  return sites.flatMap((site) => {
    if (site.id !== id) return [site];
    return fresh || site.addedOn === today ? [] : [{ ...site, leaving: true }];
  });
}
