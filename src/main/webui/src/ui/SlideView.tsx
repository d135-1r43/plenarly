import { asFan, imageUrl, type Results, type Slide } from '../api';
import { useLanguage } from '../i18n';
import { Cloud } from './Cloud';
import { Curves } from './Curves';
import { Cast, Tally } from './Election';
import { Hall } from './Hall';
import { useRolling } from './motion';

interface Props {
  slide: Slide;
  /** Missing while the results are hidden. */
  results: Results | null;
  answered?: number;
  /** How many could have answered. */
  of?: number | null;
  /** Lets the presenter take a word or an answer off the screen. */
  onHide?: (what: { id: number } | { word: string }) => void;
}

const EMPTY: Results = { people: 0, counts: null, ratings: null, words: null, entries: null, abstained: null };

/** One slide the way the room sees it. All sizes follow the font size of the surrounding `.screen` or page. */
export function SlideView({ slide, results, answered, of, onHide }: Props) {
  const { t: { slide: t } } = useLanguage();
  const asks = slide.kind !== 'CONTENT';
  const people = results?.people ?? answered ?? 0;
  return (
    <article className={`slide is-${slide.kind.toLowerCase()} ${slide.image ? 'has-image' : ''}`}>
      <div className="slide-text">
        <h2 className={slide.title ? '' : 'faint'}>{slide.title || t.untitled}</h2>
        {slide.text && <p className="slide-body">{slide.text}</p>}
        {slide.kind === 'ELECTION' ? <Tally slide={slide} results={results} /> : asks && (results ? <Chart slide={slide} results={results} onHide={onHide} /> : <p className="concealed">{t.hidden}</p>)}
        {asks && !(results && asFan(slide) && of == null) && <p className="turnout">{slide.kind === 'CHOICE' && !slide.multiple ? t.votes(people, of) : slide.kind === 'ELECTION' ? t.ballots(people, of) : t.answers(people, of)}{slide.kind === 'ELECTION' && <Cast results={results} />}</p>}
      </div>
      {slide.image && <img src={imageUrl(slide.image)} alt="" />}
    </article>
  );
}

function Chart({ slide, results, onHide }: Required<Pick<Props, 'slide'>> & { results: Results; onHide?: Props['onHide'] }) {
  const { t: { slide: t }, n } = useLanguage();
  switch (slide.kind) {
    case 'CHOICE': {
      const counts = slide.options.map((_, i) => results.counts?.[i] ?? 0);
      const most = Math.max(...counts);
      const digits = n(most).length;
      const share = (count: number) => (results.people ? (count / results.people) * 100 : 0);
      if (asFan(slide)) {
        return (
          <div className="fanned">
            <Hall total={results.people} groups={counts.map((count, i) => ({ name: `vote${i}`, count }))} label={slide.options.map((o, i) => `${o || t.option(i + 1)}: ${t.votes(counts[i])}`).join(', ')}>
              <strong><Rolling to={results.people} /></strong><span>{t.votes(results.people).replace(/^\S+ /, '')}</span>
            </Hall>
            <ul className="legend">
              {slide.options.map((option, i) => (
                <li key={i} className={most > 0 && counts[i] === most ? 'leading' : ''}>
                  <i className={`key vote${i}`} aria-hidden="true" />
                  <span className={option ? '' : 'faint'}>{option || t.option(i + 1)}</span>
                  <span className="value"><span><Rolling to={share(counts[i])} />&#8239;%</span><small style={{ minWidth: `${digits}ch` }} title={t.votes(counts[i])}>{n(counts[i])}</small></span>
                </li>
              ))}
            </ul>
          </div>
        );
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
    case 'SCALE': return <Curves slide={slide} results={results} />;
    case 'WORDS': {
      const words = (results.words ?? []).slice(0, 40);
      if (!words.length) return <p className="faint">{t.noWords}</p>;
      return <Cloud words={words} title={(w) => t.answers(w.count)}>{onHide && ((w) => <Hide label={t.remove(w.text)} onClick={() => onHide({ word: w.text })} />)}</Cloud>;
    }
    case 'OPEN': {
      const entries = results.entries ?? [];
      if (!entries.length) return <p className="faint">{t.noTexts}</p>;
      return (
        <div className="entries"><ul>
          {entries.map((e) => <li key={e.id} className={`vote${e.id % 8}`}><span>{e.text}</span>{onHide && <Hide label={t.remove(e.text)} onClick={() => onHide({ id: e.id })} />}</li>)}
        </ul></div>
      );
    }
    default: return null;
  }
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
