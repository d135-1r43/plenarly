import { useSyncExternalStore } from 'react';
import { de } from './de';
import { en } from './en';

export type { Texts } from './en';

const TEXTS = { en, de };
export type Lang = keyof typeof TEXTS;
/** What people can choose; `auto` follows the browser. */
export type Preference = Lang | 'auto';

const KEY = 'plenarly.lang';
const known = (x: string | null | undefined): x is Lang => x != null && Object.hasOwn(TEXTS, x);
const base = (tag: string) => tag.toLowerCase().split('-')[0];

function read() {
  const saved = localStorage.getItem(KEY);
  const preference: Preference = known(saved) ? saved : 'auto';
  const lang = preference === 'auto' ? navigator.languages.map(base).find(known) ?? 'en' : preference;
  // The browser's own variant knows more than the language does, such as day before month in en-GB.
  const locale = navigator.languages.find((tag) => base(tag) === lang) ?? lang;
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  document.documentElement.lang = lang;
  return { preference, lang, t: TEXTS[lang], n: (x: number) => number.format(x), when: (iso: string) => date.format(new Date(iso)) };
}

let current = read();
const listeners = new Set<() => void>();
function refresh() {
  current = read();
  listeners.forEach((l) => l());
}
addEventListener('languagechange', refresh);
// Other tabs
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) refresh(); });

/** The other language, for people without an account. Back in the browser's language, nothing needs to be remembered. */
export function switchLanguage() {
  const other: Lang = current.lang === 'de' ? 'en' : 'de';
  localStorage.removeItem(KEY);
  prefer(read().lang === other ? 'auto' : other);
}

export function prefer(preference: Preference) {
  if (preference === 'auto') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, preference);
  refresh();
}

/** The language right now, for code outside of components. */
export const language = () => current.lang;

/** Texts `t`, numbers `n` and dates `when` in the visitor's language. */
export const useLanguage = () => useSyncExternalStore(
  (l) => { listeners.add(l); return () => listeners.delete(l); },
  () => current,
);
