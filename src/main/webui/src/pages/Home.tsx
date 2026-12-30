import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KINDS, loginUrl, registerUrl, type Kind, type Results, type Slide } from '../api';
import { useLanguage, type Texts } from '../i18n';
import { Logo, wasSignedIn } from '../ui/Desk';
import { Hall } from '../ui/Hall';
import { LegalLinks } from '../ui/LegalLinks';
import { useRolling } from '../ui/motion';
import { EMPTY, SlideView } from '../ui/SlideView';
import { useTitle } from '../ui/title';

/** Votes of the example audience in the hero. */
const VOTES = [21, 33, 18];
const SEATS = 90;

export default function Home() {
  const { t: { home: t, nav, kinds }, t: all, n } = useLanguage();
  useTitle();
  const [kind, setKind] = useState<Kind>('CHOICE');
  const start = wasSignedIn()
    ? <Link className="btn call big" to="/decks">{t.open}</Link>
    : <a className="btn call big" href={registerUrl()}>{t.create}</a>;
  const sample = specimen(kind, all);
  return (
    <div className="landing">
      <a className="skip" href="#content">{nav.skip}</a>
      <div className="stagefront">
        <header className="sitenav">
          <Logo />
          <nav aria-label={nav.main}>
            <Link to="/join">{nav.join}</Link>
            {!wasSignedIn() && <a href={loginUrl()}>{nav.logIn}</a>}
          </nav>
        </header>
        <section className="hero" id="content">
          <div className="pitch">
            <h1>{t.title}</h1>
            <p>{t.lede}</p>
            {start}
          </div>
          <Vote />
        </section>
      </div>

      <section className="band">
        <div className="intro">
          <h2>{t.kinds}</h2>
          <p>{t.kindsText}</p>
        </div>
        <div className="showcase">
          <div className="picker">
            {KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}><strong>{kinds[k].name}</strong><span>{kinds[k].about}</span></button>
            ))}
          </div>
          <div className="screen" key={kind}><div className="screen-inner"><SlideView slide={sample.slide} results={sample.results} /></div></div>
        </div>
      </section>

      <section className="band tinted">
        <div className="intro"><h2>{t.how}</h2></div>
        <ol className="steps">{t.steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
      </section>

      <section className="band pair">
        <div className="intro">
          <h2>{t.qa}</h2>
          <p>{t.qaText}</p>
        </div>
        <figure className="wanted">
          <figcaption><strong>{all.report.questions}</strong><span>{t.qaBacking}</span></figcaption>
          <ol className="asked">
            {t.qaSamples.map(([text, votes], i) => (
              <li key={text} className={i === 0 ? 'leading' : ''}>
                <span className="count" aria-label={all.slide.votes(votes)}>{n(votes)}</span>
                <div><p>{text}</p><span className="track" aria-hidden="true"><i style={{ width: `${(votes / t.qaSamples[0][1]) * 100}%` }} /></span></div>
              </li>
            ))}
          </ol>
        </figure>
      </section>

      <section className="band pair ruled">
        <div className="intro"><h2>{t.privacy}</h2></div>
        <ul className="facts">{t.privacyText.map((text) => <li key={text}>{text}</li>)}</ul>
      </section>

      <section className="finale">
        <h2>{t.finale}</h2>
        {start}
        <LegalLinks />
      </section>
    </div>
  );
}

/** The hero is the product: visitors vote, and the shares in the hall shift. */
function Vote() {
  const { t: { home: { demo }, slide }, n } = useLanguage();
  const [mine, setMine] = useState<number | null>(null);
  const votes = VOTES.map((v, i) => v + (mine === i ? 1 : 0));
  const total = votes.reduce((a, b) => a + b, 0);
  const shown = Math.round(useRolling(total, 900));
  return (
    <div className="demo">
      <Hall total={SEATS} groups={votes.map((count, i) => ({ name: `vote${i}`, count }))} label={demo.options.map((o, i) => `${o}: ${slide.votes(votes[i])}`).join(', ')}>
        <strong>{n(shown)}</strong><span>{slide.votes(total).replace(/^\S+ /, '')}</span>
      </Hall>
      <fieldset>
        <legend>{demo.question}</legend>
        <div className="ballot">
          {demo.options.map((option, i) => (
            <button key={option} type="button" aria-pressed={mine === i} onClick={() => setMine(i)}>
              <i className={`key vote${i}`} aria-hidden="true" /><span>{option}</span><span className="count"><b key={votes[i]}>{n(votes[i])}</b></span>
            </button>
          ))}
        </div>
      </fieldset>
      <p className="caption" aria-live="polite">{mine === null ? demo.before : demo.after}</p>
    </div>
  );
}

function specimen(kind: Kind, { home: { samples: s } }: Texts): { slide: Slide; results: Results } {
  const [title, ...rest] = { CONTENT: s.welcome, CHOICE: s.poll, WORDS: s.words, SCALE: s.rating, OPEN: s.open, ELECTION: s.election, IDEAS: s.ideas }[kind];
  const slide: Slide = {
    id: kind, kind, title, text: kind === 'CONTENT' ? rest[0] : null, image: null, options: kind === 'CHOICE' || kind === 'SCALE' ? rest : [],
    multiple: false, hideResults: false, low: s.low, high: s.high, chart: 'BARS',
    lists: kind === 'ELECTION' ? [{ name: '', candidates: rest }] : [], votes: 3, perCandidate: 2, mixed: true,
  };
  const results: Record<Kind, Results> = {
    CONTENT: EMPTY,
    CHOICE: { ...EMPTY, people: 72, counts: [38, 13, 21] },
    WORDS: { ...EMPTY, people: 41, words: rest.map((text, i) => ({ text, count: [16, 12, 9, 7, 5, 3, 2, 1][i] })) },
    SCALE: {
      ...EMPTY, people: 58, ratings: [
        { average: 2.7, count: 58, spread: [10, 18, 15, 10, 5] }, { average: 4.1, count: 58, spread: [1, 3, 9, 21, 24] }, { average: 3.3, count: 58, spread: [6, 9, 15, 17, 11] },
      ],
    },
    ELECTION: { ...EMPTY, people: 48, counts: [51, 26, 38, 23], abstained: 1 },
    IDEAS: { ...EMPTY, people: 44, entries: rest.map((text, id) => ({ id, text })), counts: [58, 41, 19], abstained: 2 },
    OPEN: { ...EMPTY, people: 3, entries: rest.map((text, id) => ({ id, text })) },
  };
  return { slide, results: results[kind] };
}
