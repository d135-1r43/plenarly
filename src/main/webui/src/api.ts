import { language } from './i18n';

export type Kind = 'CONTENT' | 'CHOICE' | 'WORDS' | 'OPEN' | 'SCALE' | 'ELECTION' | 'IDEAS';
export const KINDS: Kind[] = ['CONTENT', 'CHOICE', 'ELECTION', 'WORDS', 'SCALE', 'OPEN', 'IDEAS'];
export const STEPS = 5;

export interface Slide {
  id: string; kind: Kind; title: string; text: string | null; image: string | null; options: string[];
  multiple: boolean; hideResults: boolean; low: string | null; high: string | null; chart: 'BARS' | 'FAN' | 'DOTS' | 'WEB';
  /** Only for elections: the candidates, in one list without a name or in several. */
  lists: { name: string; candidates: string[] }[]; votes: number; perCandidate: number; mixed: boolean;
}
export interface Results {
  people: number; counts: number[] | null; ratings: { average: number; count: number; spread: number[] }[] | null;
  words: { text: string; count: number }[] | null; 
  /** For ideas, `counts` has the votes for each of them, once they may be known. */
  entries: { id: number; text: string }[] | null; abstained: number | null;
}
export interface Question { id: number; text: string; votes: number; answered: boolean; voted: boolean; mine: boolean }

export interface PresenterView {
  t: 'presenter'; title: string; code: string; index: number; total: number; slide: Slide | null;
  /** Where a slide with several steps is; see Ideas.tsx. */
  step: number; revealed: boolean;
  answered: number;
  /** How many could have answered. */
  of: number;
  /** How many are writing an answer right now. */
  typing: number; results: Results | null; people: number;
  /** Null when the code is enough to take part. */
  invited: number | null; mails: { pending: number; sent: number; failed: number } | null; qaOpen: boolean; questions: Question[];
}
export interface AudienceView {
  t: 'audience'; title: string; index: number; total: number; slide: Slide | null; step: number;
  /** To vote on. Null before that. */
  ideas: { id: number; text: string }[] | null;
  /** Stands for the slide as it is now. Sent along with the answer, because the presenter can change it at any time. */
  asked: number | null;
  /** An election whose result is on the screen. */
  closed: boolean;
  mine: { picks: number[]; ratings: (number | null)[]; texts: string[]; ballot: number[] | null } | null;
  /** Only with invited people. */
  turnout: { invited: number; people: number; answered: number } | null; qaOpen: boolean; questions: Question[];
}

export interface DeckSummary { id: number; title: string; slideCount: number; ready: boolean; updatedAt: string }
export interface Draft { title: string; slides: Slide[]; version?: number }
export interface Deck extends Required<Draft> { id: number; updatedAt: string }
export interface SessionSummary { id: number; title: string; code: string; running: boolean; startedAt: string; endedAt: string | null; people: number; invited: number | null; deckId: number | null }
export interface PresenterDesk { id: number; title: string; code: string; presenterKey: string; running: boolean; joinBase: string; deckId: number | null }
/** A slide that was on the screen or has answers. `votable`: they survive adding, changing or removing the vote on them. */
export interface Past { slide: string; title: string; people: number; votable: boolean }
/** Whether the presentation differs from what the running session has, and what can't simply be changed any more. */
export interface Changes { pending: boolean; past: Past[] }
export interface Report {
  id: number; title: string; running: boolean; startedAt: string; endedAt: string | null; people: number; invited: number | null;
  /** While it runs, hidden `results` are null, and `step` says where the slide is. */
  slides: { slide: Slide; results: Results | null; answered: number; step: number | null }[]; questions: { text: string; votes: number; state: 'OPEN' | 'ANSWERED' | 'HIDDEN' }[];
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
  changes: (id: number) => call<Changes>('GET', `/sessions/${id}/changes`),
  /** Changes nothing if slides from the past are different that are not in `discard`, and returns those. */
  bringIn: (id: number, discard: string[]) => call<{ refused: Past[] }>('POST', `/sessions/${id}/changes`, { discard }),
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
  multiple: false, hideResults: kind === 'ELECTION', low: null, high: null, chart: 'BARS',
  lists: kind === 'ELECTION' ? [{ name: '', candidates: [] }] : [], votes: kind === 'ELECTION' || kind === 'IDEAS' ? 3 : 1, perCandidate: 1, mixed: true,
});

/** A web with fewer threads than this has no area. */
export const canWeave = (s: Slide) => s.options.filter((o) => o.trim()).length >= 3;

/** How the result is drawn. Ratings are curves unless they are a web. Fan and dots show parts of a whole, so everyone has to have exactly one answer in them. */
export const chartOf = (s: Slide): Slide['chart'] => {
  if (s.kind === 'SCALE') return s.chart === 'WEB' && canWeave(s) ? 'WEB' : 'BARS';
  return s.kind === 'CHOICE' && !s.multiple && s.chart !== 'WEB' ? s.chart : 'BARS';
};

/** Counted through all lists, the way ballots and results refer to them. */
export const candidates = (s: Slide) => s.lists.flatMap((l) => l.candidates);

/** Mirrors Slide.complete() on the server. */
export function complete(s: Slide) {
  const filled = s.options.filter((o) => o.trim()).length;
  if (s.kind === 'CONTENT') return !!(s.title.trim() || s.text?.trim() || s.image);
  if (s.kind === 'ELECTION') {
    const used = s.lists.filter((l) => l.candidates.some((c) => c.trim()));
    const people = candidates(s).filter((c) => c.trim()).length;
    return !!s.title.trim() && people >= 1 && people <= 60 && (used.length === 1 || used.every((l) => l.name.trim()));
  }
  return !!s.title.trim() && (s.kind !== 'CHOICE' || filled >= 2) && (s.kind !== 'SCALE' || filled >= 1);
}

/** 482913 is easier to read and type as 482 913. */
export const spaced = (code: string) => `${code.slice(0, 3)}\u2009${code.slice(3)}`;
