import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { candidates, type Results, type Slide } from '../api';
import { useLanguage } from '../i18n';

const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
const LIMIT = 60;

/** How to vote, in one sentence. Lists only matter if there are several. */
export function Rules({ slide }: { slide: Slide }) {
  const { t: { election: t, ideas } } = useLanguage();
  if (slide.kind === 'IDEAS') return <p className="rules">{ideas.rules(slide.votes, slide.perCandidate)}</p>;
  return <p className="rules">{t.rules(slide.votes, slide.perCandidate, slide.lists.length > 1 ? slide.mixed : null)}</p>;
}

/** Each list with its candidates and their position on the ballot. */
function ballotOf(slide: Slide) {
  let at = 0;
  return slide.lists.map((list) => ({ name: list.name, people: list.candidates.map((name) => ({ name, at: at++ })) }));
}

/** Makes the text smaller until everything fits. Where the height is free, as in the report, nothing shrinks. */
export function useFit(on = true) {
  const box = useRef<HTMLDivElement>(null);
  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    if (!on) return void el.style.removeProperty('font-size');
    let size = 1.2;
    do el.style.fontSize = `${size}em`; while (el.scrollHeight > el.clientHeight + 1 && (size *= 0.94) > 0.25);
  }, [on]);
  // After every render, because anything may have changed the text
  useLayoutEffect(() => fit());
  useEffect(() => { document.fonts.ready.then(fit); }, [fit]);
  return box;
}

/** The result on the big screen. Without results the candidates stand there in the order of the ballot. */
export function Tally({ slide, results }: { slide: Slide; results: Results | null }) {
  const { t: { election: t, slide: names }, n } = useLanguage();
  const box = useFit();
  const votes = candidates(slide).map((_, i) => results?.counts?.[i] ?? 0);
  const most = Math.max(...votes, 0);
  const lists = ballotOf(slide).map((l) => ({
    name: l.name, total: sum(l.people.map((p) => votes[p.at])), people: most ? l.people.toSorted((a, b) => votes[b.at] - votes[a.at]) : l.people,
  }));
  const several = lists.length > 1;
  const longest = Math.max(1, ...lists.map((l) => l.people.length));
  // Lists stand side by side; a single long one is broken into columns
  const columns = several ? Math.min(lists.length, 4) : longest > 30 ? 4 : longest > 16 ? 3 : longest > 7 ? 2 : 1;
  const inList = several ? 1 : columns;
  return (
    <>
      <Rules slide={slide} />
      <div className={`tally ${columns === 1 ? 'single' : ''}`} ref={box} style={{ gridTemplateColumns: `repeat(${several ? columns : 1}, minmax(0, 1fr))` }}>
        {lists.map((list, i) => (
          <section key={i}>
            {several && <h3><span>{list.name || t.list(i + 1)}</span>{results && <span>{names.votes(list.total)}</span>}</h3>}
            <ul style={columns === 1 ? undefined : { gridTemplateColumns: `repeat(${inList}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(list.people.length / inList) || 1}, auto)` }}>
              {list.people.map((p) => (
                <li key={p.at} className={most > 0 && votes[p.at] === most ? 'leading' : ''}>
                  <span className={`option ${p.name ? '' : 'faint'}`}>{p.name || '…'}</span>
                  {results && <span className="value" title={names.votes(votes[p.at])}>{n(votes[p.at])}</span>}
                  <span className="track"><i style={{ width: `${most ? (votes[p.at] / most) * 100 : 0}%` }} /></span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** Goes behind the number of ballots, so that everybody can check the sums. */
export function Cast({ results }: { results: Results | null }) {
  const { t: { election: t, slide } } = useLanguage();
  if (!results) return <span className="secret">{slide.hidden}</span>;
  return results.people > 0 && <span>{t.cast(sum(results.counts ?? []), results.abstained ?? 0)}</span>;
}

export interface BallotProps { slide: Slide; mine: number[] | null; closed: boolean; send: (ballot: number[]) => void; children: (sent: boolean) => React.ReactNode }

/** The ballot on the phone. It only lets people do what the server accepts. */
export function Ballot({ slide, mine, closed, send, children }: BallotProps) {
  const { t: { election: t, attend } } = useLanguage();
  const blank = candidates(slide).map(() => 0);
  const [ballot, setBallot] = useState(mine ?? blank);
  const confirmed = JSON.stringify(mine);
  useEffect(() => { if (confirmed !== 'null') setBallot(JSON.parse(confirmed)); }, [confirmed]);

  const lists = ballotOf(slide);
  const left = slide.votes - sum(ballot);
  const single = slide.votes === 1;
  const chosen = slide.mixed ? -1 : lists.findIndex((l) => l.people.some((p) => ballot[p.at] > 0));
  const give = (at: number, votes: number) => setBallot((b) => (single ? blank : b).with(at, votes));
  const sent = JSON.stringify(ballot) === confirmed;
  const abstained = !!mine && sum(mine) === 0;
  return (
    <form className="ballotpaper" onSubmit={(e) => { e.preventDefault(); send(ballot); }}>
      <Rules slide={slide} />
      {closed ? <p className="notice calm" role="status">{t.closed}</p> : <p className="votesleft" role="status">{t.left(left)}</p>}
      {lists.map((list, i) => {
        // With a single vote, choosing somebody else simply moves it
        const locked = closed || (!single && chosen >= 0 && chosen !== i);
        return (
          <fieldset key={i} disabled={locked}>
            {lists.length > 1 && <legend>{list.name}</legend>}
            {list.people.map(({ name, at }) => {
              const full = !single && left <= 0;
              return slide.perCandidate === 1 ? (
                <label key={at} className="choice">
                  <input type={single ? 'radio' : 'checkbox'} name="candidate" checked={ballot[at] > 0} disabled={full && !ballot[at]} onChange={(e) => give(at, e.target.checked ? 1 : 0)} /><span>{name}</span>
                </label>
              ) : (
                <div key={at} className={`choice stepper ${ballot[at] ? 'given' : ''}`} role="group" aria-label={name}>
                  <span>{name}</span>
                  <button type="button" aria-label={t.less(name)} disabled={!ballot[at]} onClick={() => give(at, ballot[at] - 1)}>−</button>
                  <output aria-live="polite">{ballot[at]}</output>
                  <button type="button" aria-label={t.more(name)} disabled={full || ballot[at] >= slide.perCandidate} onClick={() => give(at, ballot[at] + 1)}>+</button>
                </div>
              );
            })}
          </fieldset>
        );
      })}
      {!closed && (
        <>
          {chosen >= 0 && lists.length > 1 && !single && <p className="hint">{t.oneList(lists[chosen].name)}</p>}
          <button className="btn primary big" disabled={left === slide.votes || sent}>{mine ? t.change : t.submit}</button>
          <button type="button" className="btn big" disabled={abstained} onClick={() => { setBallot(blank); send(blank); }}>{t.abstain}</button>
          {abstained && sent ? <p className="received" role="status">{t.abstained}</p> : children(!!mine && sent)}
        </>
      )}
      {closed && !mine && <p>{attend.closedWithout}</p>}
    </form>
  );
}

/** Lists, number of votes and what people may do with them. */
export function ElectionForm({ slide, update }: { slide: Slide; update: (patch: Partial<Slide>) => void }) {
  const { t: { election: t } } = useLanguage();
  const { lists, votes } = slide;
  const several = lists.length > 1;
  const change = (i: number, patch: Partial<Slide['lists'][number]>) => update({ lists: lists.with(i, { ...lists[i], ...patch }) });
  const people = candidates(slide).filter((c) => c.trim()).length;
  return (
    <>
      {lists.map((list, i) => (
        <fieldset key={i} className="field candidates">
          {several && (
            <div className="listname">
              <input aria-label={t.listName(i + 1)} placeholder={t.listName(i + 1)} maxLength={60} value={list.name} onChange={(e) => change(i, { name: e.target.value })} />
              <button type="button" className="btn icon" aria-label={t.removeList(i + 1)} title={t.removeList(i + 1)} onClick={() => update({ lists: lists.toSpliced(i, 1) })}>
                <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>
              </button>
            </div>
          )}
          <label className="field">{t.candidates}
            <textarea rows={Math.min(12, Math.max(5, list.candidates.length + 1))} placeholder={t.example} value={list.candidates.join('\n')}
              onChange={(e) => change(i, { candidates: e.target.value ? e.target.value.split('\n').slice(0, 200).map((c) => c.slice(0, 100)) : [] })} />
          </label>
        </fieldset>
      ))}
      <p className={people > LIMIT ? 'notice' : 'hint'}>{people > LIMIT ? t.tooMany(people, LIMIT) : t.onePerLine}</p>
      {lists.length < 10 && <button type="button" className="btn" onClick={() => update({ lists: [...lists, { name: '', candidates: [] }] })}>{t.addList}</button>}
      <VotesForm slide={slide} update={update} />
      {votes > 1 && several && <label className="check"><input type="checkbox" checked={slide.mixed} onChange={(e) => update({ mixed: e.target.checked })} /><span>{t.mix}<small>{t.mixText}</small></span></label>}
    </>
  );
}

/** How many votes everybody has, and whether they may pile up. */
export function VotesForm({ slide, update }: { slide: Slide; update: (patch: Partial<Slide>) => void }) {
  const { t: { election, ideas } } = useLanguage();
  const { votes, perCandidate } = slide;
  const t = slide.kind === 'IDEAS' ? { ...election, ...ideas.form } : election;
  return (
    <>
      <Amount label={t.votes} value={votes} least={1} most={50} onChange={(v) => update({ votes: v, perCandidate: Math.min(perCandidate, v) })} />
      <p className="hint">{t.total(votes)}</p>
      {votes > 1 && <label className="check"><input type="checkbox" checked={perCandidate > 1} onChange={(e) => update({ perCandidate: e.target.checked ? Math.min(votes, 3) : 1 })} /><span>{t.cumulate}<small>{t.cumulateText}</small></span></label>}
      {votes > 1 && perCandidate > 1 && <Amount label={t.perCandidate} value={perCandidate} least={2} most={votes} onChange={(v) => update({ perCandidate: v })} />}
    </>
  );
}

/** A number that may be empty or wrong while somebody types it. */
function Amount({ label, value, least, most, onChange }: { label: string; value: number; least: number; most: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="field amount">{label}
      <input type="number" inputMode="numeric" min={least} max={most} value={text} onBlur={() => setText(String(value))}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (Number.isInteger(v) && v >= least && v <= most) onChange(v);
        }} />
    </label>
  );
}
