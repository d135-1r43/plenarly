import { useParams } from 'react-router-dom';
import type { Kind, Results, Slide } from '../api';
import { EMPTY, SlideView } from '../ui/SlideView';

/** Only while developing: every kind of question on the big screen, with a made-up result. */
const slide = (kind: Kind, title: string, options: string[] = []): Slide => ({
  id: `demo-${kind}`, kind, title, text: null, image: null, options, multiple: false, hideResults: false, low: 'Stimme nicht zu', high: 'Stimme voll zu', chart: 'BARS', lists: [], votes: 1, perCandidate: 1, mixed: true,
});

const DEMOS: Record<string, { slide: Slide; results: Results }> = {
  poll: {
    slide: slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten']),
    results: { ...EMPTY, people: 87, counts: [34, 12, 23, 18] },
  },
  'poll-many': {
    slide: slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten', 'Kantine und Pausenräume', 'Bessere Übergaben zwischen Früh- und Spätschicht', 'Parkplätze und Fahrradstellplätze', 'Etwas anderes']),
    results: { ...EMPTY, people: 143, counts: [28, 9, 28, 21, 14, 24, 17, 2] },
  },
  fan: {
    slide: { ...slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten']), chart: 'FAN' },
    results: { ...EMPTY, people: 87, counts: [34, 12, 23, 18] },
  },
  'fan-many': {
    slide: { ...slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten', 'Kantine und Pausenräume', 'Bessere Übergaben zwischen Früh- und Spätschicht', 'Parkplätze und Fahrradstellplätze', 'Etwas anderes']), chart: 'FAN' },
    results: { ...EMPTY, people: 143, counts: [28, 9, 28, 21, 14, 24, 17, 2] },
  },
  dots: {
    slide: { ...slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten']), chart: 'DOTS' },
    results: { ...EMPTY, people: 87, counts: [34, 12, 23, 18] },
  },
  'dots-few': { slide: { ...slide('CHOICE', 'Soll der Beitrag steigen?', ['Ja', 'Nein', 'Enthaltung']), chart: 'DOTS' }, results: { ...EMPTY, people: 8, counts: [5, 2, 1] } },
  'dots-many': {
    slide: { ...slide('CHOICE', 'Welches Thema gehen wir im ersten Quartal zuerst an?', ['Neue Schichtplanung', 'Umbau von Gebäude C', 'Weiterbildungsbudget', 'Mobiles Arbeiten']), chart: 'DOTS' },
    results: { ...EMPTY, people: 812, counts: [301, 122, 233, 156] },
  },
  election: {
    slide: { ...slide('ELECTION', 'Wer soll in den Vorstand?'), votes: 5, perCandidate: 1, lists: [{ name: '', candidates: ['Anna Berger', 'Ben Huber', 'Cem Yilmaz', 'Dora Lang', 'Emil Kraus', 'Frida Klein', 'Georg Maier'] }] },
    results: { ...EMPTY, people: 63, counts: [54, 31, 47, 22, 38, 49, 12], abstained: 2 },
  },
  'election-many': {
    slide: { ...slide('ELECTION', 'Wer soll in den Ausschuss?'), votes: 5, perCandidate: 1, lists: [{ name: '', candidates: Array.from({ length: 24 }, (_, i) => `${['Anna', 'Ben', 'Cem', 'Dora', 'Emil', 'Frida'][i % 6]} ${['Berger', 'Huber', 'Yilmaz-Schönberger', 'Lang'][Math.floor(i / 6)]}`) }] },
    results: { ...EMPTY, people: 63, counts: Array.from({ length: 24 }, (_, i) => (i * 17) % 41), abstained: 0 },
  },
  'election-lists': {
    slide: { ...slide('ELECTION', 'Wer soll in den Vorstand?'), votes: 6, perCandidate: 3, lists: [{ name: 'Gemeinsam für den Verein', candidates: ['Anna Berger', 'Ben Huber', 'Cem Yilmaz', 'Dora Lang'] }, { name: 'Jugend und Sport', candidates: ['Emil Kraus', 'Frida Klein', 'Georg Maier'] }, { name: 'Neue Wege', candidates: ['Hanna Roth', 'Ivo Pavic', 'Jana Wolf', 'Karl Sommer'] }] },
    results: { ...EMPTY, people: 63, counts: [71, 34, 29, 12, 48, 66, 21, 40, 18, 9, 5], abstained: 1 },
  },
  'words-few': { slide: slide('WORDS', 'Was macht gute Zusammenarbeit aus?'), results: { ...EMPTY, people: 3, words: [{ text: 'Vertrauen', count: 2 }, { text: 'Mut', count: 1 }] } },
  'words-many': {
    slide: slide('WORDS', 'Was macht gute Zusammenarbeit aus, wenn alle an verschiedenen Orten arbeiten?'),
    results: {
      ...EMPTY, people: 240, words: ['Vertrauen', 'gegenseitige Unterstützung im Alltag', 'Respekt', 'Offenheit', 'Zuhören', 'Humor', 'klare Ziele', 'Verlässlichkeit', 'Kaffee', 'Geduld', 'Mut', 'Feedback', 'Zeit', 'Ehrlichkeit', 'Neugier', 'Teamgeist', 'Pünktlichkeit', 'kurze Wege', 'Wertschätzung', 'Fairness', 'Struktur', 'Ruhe', 'Transparenz', 'gute Technik', 'Pausen', 'Verantwortung', 'Lob', 'Planung', 'Freiraum', 'Klarheit', 'Empathie', 'Spaß', 'weniger Meetings', 'Fokus', 'Hilfe', 'Wissen teilen', 'Toleranz', 'Energie', 'Führung', 'Lernen']
        .map((text, i) => ({ text, count: Math.max(1, Math.round(60 / (i + 1.5))) })),
    },
  },
  words: {
    slide: slide('WORDS', 'Was macht gute Zusammenarbeit aus?'),
    results: {
      ...EMPTY, people: 87, words: Object.entries({
        Vertrauen: 31, Respekt: 24, Offenheit: 19, Zuhören: 17, Humor: 13, 'klare Ziele': 12, Verlässlichkeit: 10, Kaffee: 9, Geduld: 7, Mut: 7, Feedback: 6, Zeit: 5,
        Ehrlichkeit: 5, Neugier: 4, Teamgeist: 3, Pünktlichkeit: 2, 'kurze Wege': 2, Wertschätzung: 2, Fairness: 1, Struktur: 1,
      }).map(([text, count]) => ({ text, count })),
    },
  },
  'rating-many': {
    slide: slide('SCALE', 'Wie sehen Sie das vergangene Quartal in Ihrem eigenen Arbeitsbereich?', ['Unsere Ziele waren klar', 'Ich hatte Zeit für konzentriertes Arbeiten', 'Entscheidungen wurden gut erklärt', 'Ich habe die nötige Unterstützung bekommen', 'Die Technik hat funktioniert', 'Übergaben liefen reibungslos', 'Ich konnte Neues lernen', 'Ich empfehle uns als Arbeitgeber weiter']),
    results: { ...EMPTY, people: 87, ratings: [[3, 7, 16, 32, 29], [24, 27, 18, 11, 6], [9, 17, 26, 22, 11], [1, 4, 12, 30, 40], [30, 22, 14, 12, 9], [0, 11, 29, 31, 16], [5, 14, 27, 26, 15], [0, 0, 8, 21, 58]]
      .map((spread) => { const count = spread.reduce((a, b) => a + b); return { spread, count, average: Math.round(spread.reduce((a, b, i) => a + b * (i + 1), 0) / count * 10) / 10 }; }) },
  },
  rating: {
    slide: slide('SCALE', 'Wie sehen Sie das vergangene Quartal?', ['Unsere Ziele waren klar', 'Ich hatte Zeit für konzentriertes Arbeiten', 'Entscheidungen wurden gut erklärt', 'Ich habe die nötige Unterstützung bekommen']),
    results: {
      ...EMPTY, people: 87, ratings: [
        { average: 3.9, count: 87, spread: [3, 7, 16, 32, 29] }, { average: 2.4, count: 86, spread: [24, 27, 18, 11, 6] },
        { average: 3.1, count: 85, spread: [9, 17, 26, 22, 11] }, { average: 4.2, count: 87, spread: [1, 4, 12, 30, 40] },
      ],
    },
  },
  ideas: {
    slide: { ...slide('IDEAS', 'Was sollten wir als Verein anpacken?'), votes: 3, perCandidate: 2 },
    results: { ...EMPTY, people: 44, counts: [31, 12, 27, 27, 8, 5, 14, 2, 1, 0, 3, 2], abstained: 1, entries: ['Flutlicht für den Trainingsplatz', 'Neue Trikots', 'Mehr Angebote für Ältere, zum Beispiel Gymnastik am Vormittag', 'Vereinsheim streichen', 'Sommerfest', 'Eigene App', 'Schnupperwoche für Kinder', 'Grillplatz', 'Podcast', 'Maskottchen', 'Fahrradständer', 'Bessere Webseite'].map((text, id) => ({ id, text })) },
  },
  'open-few': { slide: slide('OPEN', 'Womit sollten wir aufhören?'), results: { ...EMPTY, people: 2, entries: [{ id: 0, text: 'Alle in CC setzen' }, { id: 1, text: 'Besprechungen ohne Tagesordnung' }] } },
  'open-many': {
    slide: slide('OPEN', 'Womit sollten wir aufhören?'),
    results: { ...EMPTY, people: 60, entries: Array.from({ length: 60 }, (_, id) => ({ id, text: ['Besprechungen ohne Tagesordnung', 'Alle in CC setzen', 'Entscheidungen immer wieder neu aufrollen. Wenn etwas beschlossen ist, sollte es auch einmal gelten.', 'Folien ausdrucken', 'Dasselbe in drei Systeme eintragen'][id % 5] })) },
  },
  open: {
    slide: slide('OPEN', 'Womit sollten wir aufhören?'),
    results: {
      ...EMPTY, people: 9, entries: [
        'Besprechungen ohne Tagesordnung', 'Alle in CC setzen', 'Berichte schreiben, die niemand liest',
        'Entscheidungen immer wieder neu aufrollen. Wenn etwas beschlossen ist, sollte es auch einmal gelten.', 'Folien ausdrucken',
        'Freitagnachmittags Termine ansetzen', 'Dasselbe in drei Systeme eintragen', 'Neue Werkzeuge einführen, bevor die alten abgeschafft sind', 'Uns ständig entschuldigen',
      ].map((text, id) => ({ id, text })),
    },
  },
};

for (const kind of ['rating', 'rating-many']) DEMOS[kind.replace('rating', 'web')] = { ...DEMOS[kind], slide: { ...DEMOS[kind].slide, chart: 'WEB' } };

export default function Demo() {
  const demo = DEMOS[useParams().kind ?? ''];
  if (!demo) return null;
  return (
    <main className="stage">
      <header className="stagehead"><span className="stagetitle">Betriebsversammlung Frühjahr 2027</span><span className="joinline">plenarly.de/join <strong>482 915</strong></span></header>
      <div className="stagebody"><div className="screen"><div className="screen-inner"><SlideView slide={demo.slide} results={demo.results} /></div></div></div>
    </main>
  );
}
