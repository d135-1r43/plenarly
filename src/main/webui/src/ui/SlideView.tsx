import { useRef, useState, type PointerEvent } from 'react';
import { chartOf, imageUrl, type Results, type Slide } from '../api';
import { useLanguage } from '../i18n';
import { Carry } from './Carry';
import { Cloud } from './Cloud';
import { Curves } from './Curves';
import { Cast, Rules, Tally, useFit } from './Election';
import { Hall } from './Hall';
import { COLLECT, Ranking, RANKING, Steps } from './Ideas';
import { useRolling } from './motion';
import { Seats, votesPerDot } from './Seats';
import { Wall } from './Wall';
import { Web } from './Web';

interface Props {
  slide: Slide;
  /** Missing while the results are hidden. */
  results: Results | null;
  answered?: number;
  /** How many could have answered. */
  of?: number | null;
  /** How many are writing right now. */
  typing?: number;
  /** Only for slides with several steps. */
  step?: number;
  /** Shows everything, however long it gets. */
  whole?: boolean;
  /** Still being written, so there is nothing to answer yet. */
  waiting?: boolean;
  /** Lets the presenter take a word or an answer off the screen. */
  onHide?: (what: { id: number } | { word: string }) => void;
}

const EMPTY: Results = { people: 0, counts: null, ratings: null, words: null, entries: null, abstained: null };

/** One slide the way the room sees it. All sizes follow the font size of the surrounding `.screen` or page. */
export function SlideView({ slide, results, answered, of, typing = 0, step = results?.counts ? RANKING : COLLECT, whole, waiting, onHide }: Props) {
  const { t: { slide: t } } = useLanguage();
  const asks = slide.kind !== 'CONTENT' && !waiting;
  const ideas = slide.kind === 'IDEAS' && !waiting;
  const voting = ideas && step !== COLLECT;
  const people = results?.people ?? answered ?? 0;
  const text = useRef<HTMLDivElement>(null);
  return (
    <article className={`slide is-${slide.kind.toLowerCase()} ${slide.image ? 'has-image' : ''}`}>
      <Carry within={text} step={step}><div className="slide-text" ref={text}>
        <h2 className={slide.title ? '' : 'faint'}>{slide.title || (waiting ? t.preparing : t.untitled)}</h2>
        {ideas && !whole && <Steps step={step} />}
        {slide.text && <p className="slide-body">{slide.text}</p>}
        {waiting && slide.title && <p className="concealed">{t.preparing}</p>}
        {voting && step !== RANKING && <Rules slide={slide} />}
        {voting && step === RANKING && results ? <Ranking results={results} all={whole} /> : slide.kind === 'ELECTION' && !waiting ? <Tally slide={slide} results={results} /> : asks && (results ? <Chart slide={slide} results={results} of={of} typing={typing} voting={voting} whole={whole} onHide={onHide} /> : <p className="concealed">{t.hidden}</p>)}
        {asks && !(results && slide.kind === 'CHOICE' && chartOf(slide) !== 'BARS' && of == null) && <p className="turnout">{slide.kind === 'CHOICE' && !slide.multiple ? t.votes(people, of) : slide.kind === 'ELECTION' || voting ? t.ballots(people, of) : t.answers(people, of)}{(slide.kind === 'ELECTION' || (voting && step === RANKING)) && <Cast results={results} />}{typing > 0 && <span className="typing">{t.typing(typing)}</span>}</p>}
      </div></Carry>
      {slide.image && <img src={imageUrl(slide.image)} alt="" />}
    </article>
  );
}

function Chart({ slide, results, of, typing, voting, whole, onHide }: Pick<Props, 'slide' | 'of' | 'whole' | 'onHide'> & { results: Results; typing: number; voting: boolean }) {
  const { t: { slide: t }, n } = useLanguage();
  switch (slide.kind) {
    case 'CHOICE': {
      const counts = slide.options.map((_, i) => results.counts?.[i] ?? 0);
      const most = Math.max(...counts);
      const digits = n(most).length;
      const share = (count: number) => (results.people ? (count / results.people) * 100 : 0);
      if (chartOf(slide) !== 'BARS') {
        return <Fanned slide={slide} results={results} counts={counts} of={of} />;
      }
      return (
        <ul className="bars">
          {slide.options.map((option, i) => (
            <li key={i} className={most > 0 && counts[i] === most ? 'leading' : ''}>
              <span className={`option ${option ? '' : 'faint'}`}>{option || t.option(i + 1)}</span>
              <span className="value"><span><Rolling to={share(counts[i])} />&#8239;%</span><small style={{ minWidth: `${digits}ch` }} title={t.votes(counts[i])}>{n(counts[i])}</small></span>
              <span className="track"><i style={{ width: `${share(counts[i])}%` }} /></span>
            </li>
          ))}
        </ul>
      );
    }
    case 'SCALE': return chartOf(slide) === 'WEB' ? <Web slide={slide} results={results} /> : <Curves slide={slide} results={results} />;
    case 'WORDS': {
      const words = (results.words ?? []).slice(0, 40);
      if (!words.length) return <p className="faint">{t.noWords}</p>;
      return <Cloud words={words} title={(w) => t.answers(w.count)}>{onHide && ((w) => <Hide label={t.remove(w.text)} onClick={() => onHide({ word: w.text })} />)}</Cloud>;
    }
    case 'IDEAS':
    case 'OPEN': {
      const entries = results.entries ?? [];
      if (!entries.length && !typing) return <p className="faint">{t.noTexts}</p>;
      if (!voting && !whole) return <Wall entries={entries} typing={typing}>{(e) => <Entry entry={e} onHide={onHide} />}</Wall>;
      return <Entries entries={entries} whole={voting} onHide={onHide} />;
    }
    default: return null;
  }
}

/** What people wrote. `whole`: everything has to be on the screen at once, however small, because people choose from it. */
function Entries({ entries, whole, onHide }: Pick<Props, 'whole' | 'onHide'> & { entries: { id: number; text: string }[] }) {
  const box = useFit(!!whole);
  return (
    <div className={`entries ${whole ? 'fitted' : ''}`} ref={box}><ul>
      {entries.map((e) => <li key={e.id} data-card={e.id} className={`vote${Math.abs(e.id) % 8}`}><Entry entry={e} onHide={onHide} /></li>)}
    </ul></div>
  );
}

function Entry({ entry, onHide }: Pick<Props, 'onHide'> & { entry: { id: number; text: string } }) {
  const { t: { slide: t } } = useLanguage();
  return <><span>{entry.text}</span>{onHide && <Hide label={t.remove(entry.text)} onClick={() => onHide({ id: entry.id })} />}</>;
}

/** The half circle with its legend. Pointing at one answer, in either of them, brings it forward while the speaker talks about it. */
function Fanned({ slide, results, counts, of }: Pick<Props, 'slide' | 'of'> & { results: Results; counts: number[] }) {
  const { t: { slide: t }, n } = useLanguage();
  const [picked, setPicked] = useState<number | null>(null);
  const { people } = results;
  const most = Math.max(...counts);
  const dots = chartOf(slide) === 'DOTS';
  const room = Math.max(of ?? 0, people);
  const groups = counts.map((count, i) => ({ name: `vote${i}`, count }));
  const label = slide.options.map((o, i) => `${o || t.option(i + 1)}: ${t.votes(counts[i])}`).join(', ');
  const state = (i: number) => (picked === null ? '' : picked === i ? 'picked' : 'aside');
  const point = (e: PointerEvent) => {
    // Between two dots nothing changes, so that it doesn't flicker
    const name = (e.target as Element).closest('[data-group]')?.getAttribute('data-group');
    if (name) setPicked(groups.findIndex((g) => g.name === name));
  };
  const figure = { total: dots ? room : people, groups: groups.map((g, i) => ({ ...g, state: state(i) })), label };
  const middle = (
    <>
      <strong className={picked === null ? '' : `vote${picked}`}><Rolling to={picked === null ? people : counts[picked]} /></strong>
      <span>{picked === null ? t.votes(people).replace(/^\S+ /, '') : t.outOf(t.votes(people))}</span>
    </>
  );
  return (
    <div className={`fanned ${dots ? 'dotted' : ''}`} onPointerLeave={() => setPicked(null)}>
      <div onPointerOver={point} onPointerLeave={() => setPicked(null)}>
        {dots ? <Seats {...figure}>{middle}</Seats> : <Hall {...figure}>{middle}</Hall>}
        {dots && votesPerDot(room) > 1 && <p className="scale-note">{t.perDot(votesPerDot(room))}</p>}
      </div>
      <ul className="legend" onPointerLeave={() => setPicked(null)}>
        {slide.options.map((option, i) => (
          <li key={i} className={`${most > 0 && counts[i] === most ? 'leading' : ''} ${state(i)}`} onPointerEnter={() => setPicked(i)}>
            <i className={`key vote${i}`} aria-hidden="true" />
            <span className={option ? '' : 'faint'}>{option || t.option(i + 1)}</span>
            <span className="value"><span><Rolling to={people ? (counts[i] / people) * 100 : 0} />&#8239;%</span><small style={{ minWidth: `${n(most).length}ch` }} title={t.votes(counts[i])}>{n(counts[i])}</small></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Counts up to a whole number. */
function Rolling({ to }: { to: number }) {
  const { n } = useLanguage();
  return <>{n(Math.round(useRolling(to)))}</>;
}

const Hide = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="hide" aria-label={label} title={label} onClick={onClick}>
    <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>
  </button>
);

export { EMPTY };
