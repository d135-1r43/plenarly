import type { Results, Slide } from '../api';
import { useLanguage } from '../i18n';
import { Ballot, useFit, VotesForm, type BallotProps } from './Election';

export const COLLECT = 0;
export const VOTE = 1;
export const RANKING = 2;
/** More places than this can't be read from the back row. */
const PLACES = 8;

/** Where the slide is on its way from the first idea to the ranking. */
export function Steps({ step }: { step: number }) {
  const { t: { ideas: t } } = useLanguage();
  return <ol className="way">{t.steps.map((name, i) => <li key={i} aria-current={i === step ? 'step' : undefined}>{name}</li>)}</ol>;
}

/** The cards from the vote, the best first and in the same colours. Those with equally many votes share a place. */
export function Ranking({ results, all }: { results: Results; all?: boolean }) {
  const { t: { ideas: t, slide: names }, n } = useLanguage();
  const box = useFit();
  const counts = results.counts ?? [];
  const sorted = (results.entries ?? []).map((idea, i) => ({ ...idea, votes: counts[i] ?? 0 })).toSorted((a, b) => b.votes - a.votes);
  const shown = all ? sorted : sorted.slice(0, PLACES);
  const most = sorted[0]?.votes ?? 0;
  // Two columns, down and then up again, keep the words large enough for the back row
  const paired = !all && shown.length > 5;
  if (!sorted.length) return <p className="faint">{names.noTexts}</p>;
  return (
    <>
      <div className="ranking" ref={box}>
        <ol className={paired ? 'paired' : ''} style={paired ? { gridTemplateRows: `repeat(${Math.ceil(shown.length / 2)}, auto)` } : undefined}>
          {shown.map((idea) => (
            <li key={idea.id} data-card={idea.id} className={`vote${Math.abs(idea.id) % 8} ${most > 0 && idea.votes === most ? 'leading' : ''}`}>
              <span className="place">{n(sorted.findIndex((other) => other.votes === idea.votes) + 1)}</span>
              <span className="option">{idea.text}</span>
              <span className="track"><i style={{ width: `${most ? (idea.votes / most) * 100 : 0}%` }} /></span>
              <span className="value" title={names.votes(idea.votes)}>{n(idea.votes)}</span>
            </li>
          ))}
        </ol>
      </div>
      {shown.length < sorted.length && <p className="faint">{t.others(sorted.length - shown.length)}</p>}
    </>
  );
}

/** The ballot on the phone, with the ideas as candidates. */
export function IdeaBallot({ slide, ideas, send, ...rest }: Omit<BallotProps, 'send'> & { ideas: { id: number; text: string }[]; send: (vote: { ballot: number[]; ideas: number[] }) => void }) {
  const { t: { slide: t } } = useLanguage();
  if (!ideas.length) return <p>{t.noTexts}</p>;
  const ids = ideas.map((i) => i.id);
  return <Ballot key={ids.join()} {...rest} slide={{ ...slide, lists: [{ name: '', candidates: ideas.map((i) => i.text) }] }} send={(ballot) => send({ ballot, ideas: ids })} />;
}

/** The vote on the answers to an open question: none, or what people may do. Keeps the answers that are there. */
export function VoteForm({ slide, update }: { slide: Slide; update: (patch: Partial<Slide>) => void }) {
  const { t: { ideas: t } } = useLanguage();
  const on = slide.kind === 'IDEAS';
  return (
    <fieldset className="field turn">
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => update(e.target.checked ? { kind: 'IDEAS', votes: slide.votes > 1 ? slide.votes : 3 } : { kind: 'OPEN' })} />
        <span>{t.convert}<small>{t.convertText}</small></span>
      </label>
      {on && <VotesForm slide={slide} update={update} />}
    </fieldset>
  );
}
