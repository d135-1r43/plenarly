import { imageUrl, STEPS, type Results, type Slide } from '../api';
import { useLanguage } from '../i18n';
import { useRolling } from './motion';

interface Props {
  slide: Slide;
  /** Missing while the results are hidden. */
  results: Results | null;
  answered?: number;
  /** Lets the presenter take a word or an answer off the screen. */
  onHide?: (what: { id: number } | { word: string }) => void;
}

const EMPTY: Results = { people: 0, counts: null, ratings: null, words: null, entries: null };

/** One slide the way the room sees it. All sizes follow the font size of the surrounding `.screen` or page. */
export function SlideView({ slide, results, answered, onHide }: Props) {
  const { t: { slide: t } } = useLanguage();
  const asks = slide.kind !== 'CONTENT';
  const people = results?.people ?? answered ?? 0;
  return (
    <article className={`slide is-${slide.kind.toLowerCase()} ${slide.image ? 'has-image' : ''}`}>
      <div className="slide-text">
        <h2 className={slide.title ? '' : 'faint'}>{slide.title || t.untitled}</h2>
        {slide.text && <p className="slide-body">{slide.text}</p>}
        {asks && (results ? <Chart slide={slide} results={results} onHide={onHide} /> : <p className="concealed">{t.hidden}</p>)}
        {asks && <p className="turnout">{slide.kind === 'CHOICE' && !slide.multiple ? t.votes(people) : t.answers(people)}</p>}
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
      const share = (count: number) => (results.people ? (count / results.people) * 100 : 0);
      return (
        <ul className="bars">
          {slide.options.map((option, i) => (
            <li key={i}>
              <span className={option ? '' : 'faint'}>{option || t.option(i + 1)}</span>
              <span className="value"><Percent of={share(counts[i])} />&#8239;% <small>({n(counts[i])})</small></span>
              <span className="track"><i style={{ width: `${share(counts[i])}%` }} /></span>
            </li>
          ))}
        </ul>
      );
    }
    case 'SCALE': {
      return (
        <div className="ratings">
          <ul>
            {slide.options.map((statement, i) => {
              const r = results.ratings?.[i] ?? { average: 0, count: 0, spread: Array<number>(STEPS).fill(0) };
              const most = Math.max(1, ...r.spread);
              return (
                <li key={i}>
                  <span className={statement ? '' : 'faint'}>{statement || t.option(i + 1)}</span>
                  <span className="spread" role="img" aria-label={r.spread.map((count, s) => t.step(s + 1, t.votes(count))).join(', ')}>
                    {r.spread.map((count, s) => <span key={s} title={t.step(s + 1, t.votes(count))}><i style={{ height: `${(count / most) * 100}%` }} /></span>)}
                  </span>
                  <span className="value" title={t.average(n(r.average))}>{r.count ? r.average.toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1 }) : '–'}</span>
                </li>
              );
            })}
          </ul>
          <p className="ends"><span>1{slide.low && ` ${slide.low}`}</span><span>{slide.high && `${slide.high} `}{STEPS}</span></p>
        </div>
      );
    }
    case 'WORDS': {
      const words = (results.words ?? []).slice(0, 40);
      const most = Math.max(1, ...words.map((w) => w.count));
      if (!words.length) return <p className="faint">{t.noWords}</p>;
      return (
        <ul className="cloud">
          {middle(words).map((w) => (
            <li key={w.text.toLowerCase()} style={{ fontSize: `${1 + 1.9 * Math.sqrt((w.count - 1) / Math.max(1, most - 1))}em` }} title={t.answers(w.count)}>
              {w.text}{onHide && <Hide label={t.remove(w.text)} onClick={() => onHide({ word: w.text })} />}
            </li>
          ))}
        </ul>
      );
    }
    case 'OPEN': {
      const entries = results.entries ?? [];
      if (!entries.length) return <p className="faint">{t.noTexts}</p>;
      return (
        <ul className="entries">
          {entries.map((e) => <li key={e.id}>{e.text}{onHide && <Hide label={t.remove(e.text)} onClick={() => onHide({ id: e.id })} />}</li>)}
        </ul>
      );
    }
    default: return null;
  }
}

const Percent = ({ of }: { of: number }) => <>{Math.round(useRolling(of))}</>;

const Hide = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="hide" aria-label={label} title={label} onClick={onClick}>
    <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>
  </button>
);

/** The most frequent words in the middle, the rest around them. */
function middle<T>(sorted: T[]) {
  const out: T[] = [];
  sorted.forEach((w, i) => (i % 2 ? out.unshift(w) : out.push(w)));
  return out;
}

export { EMPTY };
