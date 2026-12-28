// Records Plenarly's real screens for the film, frame by frame and with made-up sessions. The app runs in development
// (./mvnw quarkus:dev); its API and live socket are replaced inside the browser, so nothing gets into the database.
//   node record-ui.mjs [lobby poll phone retro lecture club questions sunrise]
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const { launch, VIRTUAL_CLOCK } = await import(join(homedir(), '.claude/skills/prodvid/scripts/lib.mjs'));
const here = import.meta.dirname;
(0, eval)(readFileSync(join(here, 'film.js'), 'utf8'));
const F = globalThis.FILM;
const APP = 'http://localhost:8090', FPS = 30, STEP = .15;

const slide = (kind, title, more = {}) => ({ id: kind, kind, title, text: null, image: null, options: [], multiple: false, hideResults: false, low: null, high: null, chart: 'BARS', lists: [], votes: 1, perCandidate: 1, mixed: true, ...more });
const none = { people: 0, counts: null, ratings: null, words: null, entries: null, abstained: null };
const presenter = (title, s, results, more = {}) => ({ t: 'presenter', title, code: '482915', index: s ? 0 : -1, total: 5, slide: s, step: 0, revealed: true, answered: results?.people ?? 0, of: 150, results, people: 150, invited: null, mails: null, qaOpen: true, questions: [], ...more });
const here_ = (crowd, t) => crowd.filter((p) => p.at <= t);

const TOPICS = ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildung', 'Mobiles Arbeiten'];
const poll = slide('CHOICE', 'Welches Thema gehen wir zuerst an?', { options: TOPICS, chart: 'DOTS' });
const IDEAS = ['Kürzeres Daily', 'Weniger parallele Tickets', 'Reviews am selben Tag', 'Ein Nachmittag ohne Termine', 'Technische Schulden einplanen', 'Öfter zu zweit arbeiten'];
const IDEA_VOTES = [5, 8, 6, 3, 2, 3];
const retro = slide('IDEAS', 'Was ändern wir im nächsten Sprint?', { votes: 3, perCandidate: 1 });
const WORDS = { 'p-Wert': 34, Varianz: 22, Signifikanz: 18, Stichprobe: 15, Konfidenzintervall: 13, Korrelation: 10, 't-Test': 9, Nullhypothese: 8, Regression: 6, Median: 4, Ausreißer: 3, Normalverteilung: 3, Streuung: 2, Quantile: 2, Skalenniveau: 1 };
const lecture = slide('WORDS', 'Was ist heute noch unklar?');
const wordOf = (() => { // a fixed order in which the words arrive
  const all = Object.entries(WORDS).flatMap(([w, n]) => Array.from({ length: n }, (_, i) => [w, (i + .5) / n]));
  return all.sort((a, b) => a[1] - b[1]).map(([w]) => w);
})();
const BOARD = ['Anna Berger', 'Ben Huber', 'Cem Yilmaz', 'Dora Lang', 'Emil Kraus', 'Frida Klein'];
const club = slide('ELECTION', 'Wer soll in den Vorstand?', { hideResults: true, votes: 3, perCandidate: 1, lists: [{ name: '', candidates: BOARD }] });
const ASKED = [['Bleibt die Kantine während des Umbaus offen?', 6, 21], ['Ab wann gilt der neue Schichtplan?', 9, 13], ['Wer entscheidet über Homeoffice-Tage?', 3, 38], ['Bekommen wir die Folien im Anschluss?', 1, 8]];

const phone = (picks) => ({ t: 'audience', title: 'Betriebsversammlung', index: 0, total: 5, slide: poll, step: 0, ideas: null, asked: 1, closed: false, mine: { picks, ratings: [], texts: [], ballot: null }, turnout: null, qaOpen: true, questions: [] });

const CLIPS = {
  lobby: { view: (t) => presenter('Betriebsversammlung', null, null, { people: here_(F.lobby, t).length }) },
  poll: {
    view: (t) => {
      const v = here_(F.poll, t);
      return presenter('Betriebsversammlung', poll, { ...none, people: v.length, counts: TOPICS.map((_, i) => v.filter((p) => p.o === i).length) });
    },
  },
  phone: { path: '/s/482915', width: 390, height: 800, scale: 2, view: () => phone([]), tap: { at: 1.0, on: '.choice:nth-of-type(1)' } },
  retro: {
    view: (t) => {
      const entries = IDEAS.map((text, id) => ({ id, text }));
      if (t >= F.RETRO_RANK) return presenter('Sprint-Retrospektive', retro, { ...none, people: 9, entries, counts: IDEA_VOTES, abstained: 0 }, { of: 9, people: 9, step: 2 });
      const n = here_(F.retro, t).length;
      return presenter('Sprint-Retrospektive', retro, { ...none, people: n, entries: entries.slice(0, Math.round(n * entries.length / 9)) }, { of: 9, people: 9 });
    },
  },
  lecture: {
    // In a few steps, so that the words have time to find their places
    view: (t) => {
      const n = t < .3 ? 5 : here_(F.lecture, [.9, 1.8, 2.9].find((s) => t < s + .15) ?? 9).length;
      const count = {};
      for (const w of wordOf.slice(0, n)) count[w] = (count[w] ?? 0) + 1;
      return presenter('Statistik I, Vorlesung 7', lecture, { ...none, people: n, words: Object.entries(count).map(([text, c]) => ({ text, count: c })).sort((a, b) => b.count - a.count || (a.text < b.text ? -1 : 1)) });
    },
  },
  club: {
    view: (t) => {
      const n = here_(F.club, t).length;
      const open = t >= F.CLUB_REVEAL;
      return presenter('Mitgliederversammlung', club, open ? { ...none, people: 64, counts: [49, 22, 41, 17, 28, 35], abstained: 0 } : null, { of: 64, people: 64, revealed: open, answered: n });
    },
  },
  questions: {
    scale: 2,
    // The panel is open from the start
    before: (page) => page.evaluate(() => [...document.querySelectorAll('.controls button')].find((b) => b.textContent.startsWith('Fragen')).click()),
    view: (t) => {
      const u = Math.min(1, Math.max(0, (Math.floor(t / .6) * .6 - .3) / 2.4));
      const questions = ASKED.map(([text, a, b], id) => ({ id: id + 1, text, votes: Math.round(a + (b - a) * u * u * (3 - 2 * u)), answered: false, voted: false, mine: false })).sort((a, b) => b.votes - a.votes || a.id - b.id);
      return presenter('Betriebsversammlung', poll, { ...none, people: 150, counts: [58, 21, 41, 30] }, { questions });
    },
  },
};

const SOCKET = `(() => { const Real = window.WebSocket;
  class Fake { constructor() { this.readyState = 1; window.__ws = this; queueMicrotask(() => this.onopen?.()); }
    send(m) { m = JSON.parse(m); if (m.t === 'answer') window.__picked = m.picks; } close() {} static OPEN = 1; }
  window.WebSocket = new Proxy(Real, { construct: (R, [url, p]) => String(url).includes('/ws/') ? new Fake() : new R(url, p) }); })();`;

const browser = await launch();
async function record(name) {
  const c = CLIPS[name];
  const out = join(here, 'clips', name);
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const context = await browser.newContext({ viewport: { width: c.width ?? 1600, height: c.height ?? 900 }, deviceScaleFactor: c.scale ?? 1.25, locale: 'de-DE' });
  await context.addInitScript(VIRTUAL_CLOCK); await context.addInitScript(SOCKET);
  await context.route('**/api/sessions/7', (r) => r.fulfill({ json: { id: 7, title: '', code: '482915', presenterKey: 'x', running: true, joinBase: 'https://plenarly.de', deckId: null } }));
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(name, e.message));
  await page.goto(APP + (c.path ?? '/present/7'));
  // In full screen the app hides its controls by itself
  await page.addStyleTag({ content: '.stage .controls { visibility: hidden; height: 1.2rem; min-height: 0; padding: 0; overflow: hidden } .legal, .phone footer { display: none }' });
  // The grainy sunrise as a picture: the same look, but drawing the filter for every frame takes minutes
  if (!c.path) await page.addStyleTag({ content: `.stage::before { filter: none !important; background: url(data:image/jpeg;base64,${readFileSync(join(here, 'assets/sunrise.jpg'), 'base64')}) 0 0 / 100% 100% !important }` });
  await page.waitForFunction(() => window.__ws?.onmessage, null, { polling: 100 });
  let clock = 0, last = '';
  const settle = () => page.evaluate(() => new Promise((r) => { let n = 3; const c = new MessageChannel(); c.port1.onmessage = () => (n-- ? c.port2.postMessage(0) : r()); c.port2.postMessage(0); }));
  const push = async (view) => { const s = JSON.stringify(view); if (s === last) return; last = s; await page.evaluate((d) => window.__ws.onmessage({ data: d }), s); await settle(); };
  const seek = async (ms) => { clock = ms; await page.evaluate((t) => window.__seek(t), ms); await settle(); };
  await push(c.view(-1)); await page.evaluate(() => document.fonts.ready);
  if (c.before) { await c.before(page); await settle(); }
  for (let i = 1; i <= 90; i++) await seek(i * 1000 / 30); // entrances are over when the clip starts
  const base = clock, frames = Math.round(4.9 * FPS);
  let picked = false;
  for (let f = 0; f < frames; f++) {
    const t = f / FPS;
    if (c.tap) {
      if (t >= c.tap.at && !picked) { picked = true; await page.evaluate(() => document.querySelector('.choice input').click()); await settle(); }
      if (picked && t >= c.tap.at + .15) await push(phone([0]));
    } else await push(c.view(Math.floor(t / STEP + 1e-6) * STEP));
    await seek(base + t * 1000 + 1);
    await page.screenshot({ path: join(out, String(f + 1).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
  }
  if (c.tap) console.log('tap target', await page.locator('.choice').first().boundingBox());
  await context.close();
  console.log(name, frames);
}
async function sunrise() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(APP + '/demo/none'); await page.goto(APP + '/demo/poll');
  await page.addStyleTag({ content: '.stage > * { visibility: hidden }' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(here, 'assets/sunrise.jpg'), type: 'jpeg', quality: 95 });
  await page.close();
}
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : [...Object.keys(CLIPS), 'sunrise'];
if (wanted.includes('sunrise')) await sunrise(); // the others need it
await Promise.all(wanted.filter((n) => n !== 'sunrise').map(record));
await browser.close();
