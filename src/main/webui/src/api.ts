import { language } from './i18n';

export type Kind = 'CONTENT' | 'CHOICE' | 'WORDS' | 'OPEN' | 'SCALE';
export const KINDS: Kind[] = ['CONTENT', 'CHOICE', 'WORDS', 'SCALE', 'OPEN'];
export const STEPS = 5;

export interface Slide {
  id: string; kind: Kind; title: string; text: string | null; image: string | null; options: string[];
  multiple: boolean; hideResults: boolean; low: string | null; high: string | null; chart: 'BARS' | 'FAN';
}
export interface Results {
  people: number; counts: number[] | null; ratings: { average: number; count: number; spread: number[] }[] | null;
  words: { text: string; count: number }[] | null; entries: { id: number; text: string }[] | null;
}
export interface Question { id: number; text: string; votes: number; answered: boolean; voted: boolean; mine: boolean }

export interface PresenterView {
  t: 'presenter'; title: string; code: string; index: number; total: number; slide: Slide | null; revealed: boolean;
  answered: number; results: Results | null; people: number;
  /** Null when the code is enough to take part. */
  invited: number | null; mails: { pending: number; sent: number; failed: number } | null; qaOpen: boolean; questions: Question[];
}
export interface AudienceView {
  t: 'audience'; title: string; index: number; total: number; slide: Slide | null;
  mine: { picks: number[]; ratings: (number | null)[]; texts: string[] } | null;
  /** Only with invited people. */
  turnout: { invited: number; people: number; answered: number } | null; qaOpen: boolean; questions: Question[];
}

export interface DeckSummary { id: number; title: string; slideCount: number; ready: boolean; updatedAt: string }
export interface Draft { title: string; slides: Slide[]; version?: number }
export interface Deck extends Required<Draft> { id: number; updatedAt: string }
export interface SessionSummary { id: number; title: string; code: string; running: boolean; startedAt: string; endedAt: string | null; people: number; invited: number | null }
export interface PresenterDesk { id: number; title: string; code: string; presenterKey: string; running: boolean; joinBase: string }
export interface Report {
  id: number; title: string; running: boolean; startedAt: string; endedAt: string | null; people: number; invited: number | null;
  slides: { slide: Slide; results: Results }[]; questions: { text: string; votes: number; state: 'OPEN' | 'ANSWERED' | 'HIDDEN' }[];
}

/** Who runs this installation; see LegalConfig on the server. */
export type Operator = Record<'name' | 'address' | 'email' | 'phone' | 'representative' | 'register' | 'vatId' | 'dataProtectionOfficer' | 'hosting' | 'mail', string | null> & { mailInUsa: boolean; contactForm: boolean; accessLog: boolean };

/** Keycloak shows its pages in the language chosen here. */
export const loginUrl = () => `/api/auth/login?ui_locales=${language()}`;
export const registerUrl = () => `${loginUrl()}&prompt=create`;
const RETURN = 'plenarly.return';
/** For a login that ran out: afterwards people are back where they were. */
export function signInAgain() {
  sessionStorage.setItem(RETURN, location.pathname);
  location.assign(loginUrl());
}
/** The server always leads to the presentations after signing in; this goes on from there. Call before the first render. */
export function resume() {
  const path = sessionStorage.getItem(RETURN);
  if (location.pathname !== '/decks') return;
  sessionStorage.removeItem(RETURN);
  if (path) history.replaceState(null, '', path);
}
export const LOGOUT = '/api/auth/logout';
export const passwordUrl = () => `/api/auth/password?ui_locales=${language()}`;

export type Me = { username: string; email: string | null };
export const imageUrl = (id: string) => `/api/images/${id}`;
export const csvUrl = (id: number) => `/api/sessions/${id}/results.csv?lang=${language()}`;

export class ApiError extends Error {
  constructor(readonly status: number) { super(`The server answered with ${status}`); }
  /** 499 is how Quarkus tells JavaScript that the session is gone. */
  get signedOut() { return this.status === 499 || this.status === 401; }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const file = body instanceof Blob;
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'X-Requested-With': 'JavaScript', 'Accept-Language': language(),
      ...(body ? { 'Content-Type': file ? 'application/octet-stream' : 'application/json' } : {}),
    },
    body: file ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new ApiError(res.status);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  me: () => call<Me>('GET', '/me'),
  operator: () => call<Operator>('GET', '/legal'),
  contact: (message: { email: string; text: string; website: string }) => call<void>('POST', '/contact', message),
  decks: () => call<DeckSummary[]>('GET', '/decks'),
  deck: (id: string) => call<Deck>('GET', `/decks/${id}`),
  createDeck: (draft: Draft) => call<Deck>('POST', '/decks', draft),
  saveDeck: (id: string, draft: Draft) => call<Deck>('PUT', `/decks/${id}`, draft),
  copyDeck: (id: number) => call<Deck>('POST', `/decks/${id}/copy`),
  deleteDeck: (id: number) => call<void>('DELETE', `/decks/${id}`),
  upload: (file: Blob) => call<{ id: string }>('POST', '/images', file),
  /** With `emails` only these people can take part; each gets a personal link. */
  open: (deckId: number, emails?: string[]) => call<{ id: number; code: string }>('POST', '/sessions', { deckId, emails }),
  allowance: () => call<{ available: boolean; left: number }>('GET', '/sessions/invitations'),
  undelivered: (id: number) => call<{ failed: string[] }>('GET', `/sessions/${id}/invitations`),
  invite: (id: number, emails: string[]) => call<void>('POST', `/sessions/${id}/invitations`, { emails }),
  retryInvitations: (id: number) => call<void>('POST', `/sessions/${id}/invitations/retry`),
  sessions: () => call<SessionSummary[]>('GET', '/sessions'),
  session: (id: string) => call<PresenterDesk>('GET', `/sessions/${id}`),
  report: (id: string) => call<Report>('GET', `/sessions/${id}/results`),
  deleteSession: (id: number) => call<void>('DELETE', `/sessions/${id}`),
  exists: (code: string) => call<{ exists: boolean }>('GET', `/rooms/${encodeURIComponent(code)}`),
};

/** A random UUID. `crypto.randomUUID` is missing on phones that open a development server over plain HTTP. */
export function randomId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export const blankSlide = (kind: Kind): Slide => ({
  id: randomId(), kind, title: '', text: null, image: null, options: kind === 'CHOICE' ? ['', ''] : kind === 'SCALE' ? [''] : [],
  multiple: false, hideResults: false, low: null, high: null, chart: 'BARS',
});

/** The fan shows parts of a whole, so everyone has to have exactly one answer in it. */
export const asFan = (s: Slide) => s.kind === 'CHOICE' && s.chart === 'FAN' && !s.multiple;

/** Mirrors Slide.complete() on the server. */
export function complete(s: Slide) {
  const filled = s.options.filter((o) => o.trim()).length;
  if (s.kind === 'CONTENT') return !!(s.title.trim() || s.text?.trim() || s.image);
  return !!s.title.trim() && (s.kind !== 'CHOICE' || filled >= 2) && (s.kind !== 'SCALE' || filled >= 1);
}

/** 482913 is easier to read and type as 482 913. */
export const spaced = (code: string) => `${code.slice(0, 3)}\u2009${code.slice(3)}`;
