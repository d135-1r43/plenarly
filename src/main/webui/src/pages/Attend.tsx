import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { complete, imageUrl, randomId, STEPS, type AudienceView, type Slide } from '../api';
import { useLanguage } from '../i18n';
import { useReconnect, useRoom, type FromAudience, type Send } from '../room';
import { Logo } from '../ui/Desk';
import { Ballot } from '../ui/Election';
import { COLLECT, IdeaBallot } from '../ui/Ideas';
import { LegalLinks } from '../ui/LegalLinks';
import { useShuffle } from '../ui/motion';
import { useTyping } from '../ui/typing';
import { useTitle } from '../ui/title';

type SendAnswer = Send<FromAudience>;

/** The same number for the same browser and session, so that a reload neither loses nor doubles an answer. */
function whoAmI(code: string) {
  const key = `plenarly.participant.${code}`;
  let id = localStorage.getItem(key);
  if (!id) localStorage.setItem(key, id = randomId());
  return id;
}

/**
 * The key from a personal link. It moves from the address to this browser's storage, so that nobody passes it on by copying the
 * address, and a reload still works.
 */
function ticketFor(code: string) {
  const key = `plenarly.ticket.${code}`;
  if (location.hash.length > 1) {
    localStorage.setItem(key, location.hash.slice(1));
    history.replaceState(history.state, '', location.pathname);
  }
  return localStorage.getItem(key) ?? undefined;
}

/** The phone in the audience. */
export default function Attend() {
  const { code = '' } = useParams();
  const { t: { attend: t, slide, ideas }, n } = useLanguage();
  const hello = useMemo(() => ({ t: 'join' as const, participant: whoAmI(code), ticket: ticketFor(code) }), [code]);
  const { view, problem, ended, online, send } = useRoom<AudienceView, FromAudience>(code, hello);
  useTitle(view?.title);
  const [tab, setTab] = useState<'slide' | 'questions'>('slide');
  // Another personal link opened in the same tab doesn't load the page again by itself
  useEffect(() => {
    const reload = () => { if (location.hash.length > 1) location.reload(); };
    addEventListener('hashchange', reload);
    return () => removeEventListener('hashchange', reload);
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [view?.slide?.id, view?.step]);
  // The presenter changed the question while it was on this screen
  const waiting = !!view?.slide && !complete(view.slide);
  const now = { slide: view?.slide?.id, asked: view?.asked, waiting };
  const first = useRef(now);
  // Nobody could answer before the question was finished, so that is no change
  if (first.current.slide !== now.slide || first.current.waiting) first.current = now;
  const changed = !waiting && first.current.asked !== view?.asked;
  // A new slide replaces what had the focus. Whoever was in there goes on at its heading instead of the top of the page
  const panel = useRef<HTMLDivElement>(null);
  const shown = view?.slide ? `${view.slide.id} ${view.asked} ${view.step}` : '';
  const inside = panel.current?.contains(document.activeElement) ?? false;
  useLayoutEffect(() => {
    if (inside && !panel.current?.contains(document.activeElement)) panel.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    // Only when the slide is another one
  }, [shown]); // oxlint-disable-line react-hooks/exhaustive-deps
  const news = view?.slide && [
    changed && view.slide.kind !== 'CONTENT' && t.changed,
    `${t.slide} ${n(view.index + 1)}: ${view.slide.title || view.slide.text || t.look}`,
    waiting && slide.preparing,
    view.slide.kind === 'IDEAS' && view.step !== COLLECT && ideas.steps[view.step],
  ].filter(Boolean).join(' ');

  if (problem?.reason === 'invited-only') {
    return (
      <div className="phone"><header><Logo /></header>
        <main className="message"><h1>{t.invitedOnly}</h1><p>{t.invitedOnlyText}</p></main>
        <LegalLinks />
      </div>
    );
  }
  if (ended || problem?.reason === 'no-session') {
    return (
      <div className="phone"><header><Logo /></header>
        <main className="message">
          <h1>{ended ? t.ended : t.noSession}</h1>
          <p>{ended ? t.endedText : t.noSessionText}</p>
          {!ended && <Link className="btn primary" to="/join">{t.other}</Link>}
        </main>
        <LegalLinks />
      </div>
    );
  }
  if (!view) return <div className="phone"><header><Logo /></header><main className="message">{problem ? <p role="alert">{t.problems[problem.reason] ?? t.problems.other}</p> : !online && <p>{t.offline}</p>}</main></div>;

  return (
    <div className="phone attending">
      <header><strong>{view.title}</strong></header>
      <main>
        {/* Always there, because screen readers only notice changes inside of it */}
        <p className="unseen" role="status">{news}</p>
        {!online && <p className="notice" role="alert">{t.offline}</p>}
        {problem && <p className="notice" role="alert">{t.problems[problem.reason] ?? t.problems.other}</p>}
        {view.turnout && <p className="turnoutline">{t.present(view.turnout.people, view.turnout.invited)}{view.slide && view.slide.kind !== 'CONTENT' && !waiting && <strong>{slide.turnout(view.turnout.answered, view.turnout.invited)}</strong>}</p>}
        {/* Both stay, so that nobody loses what they have entered by looking at the other */}
        <div className="panel" ref={panel} hidden={tab !== 'slide'}>
          {view.slide && waiting ? <Preparing key={shown} slide={view.slide} /> : view.slide ? <Respond key={shown} slide={view.slide} step={view.step} ideas={view.ideas ?? []} asked={view.asked!} changed={changed} mine={view.mine!} closed={view.closed} online={online} refused={problem?.n ?? 0} send={send} />
          : <div className="message"><h1 tabIndex={-1}>{t.waiting}</h1><p>{t.waitingText}</p></div>}
        </div>
        <div className="panel" hidden={tab !== 'questions'}><Ask view={view} send={send} /></div>
      </main>
      <LegalLinks />
      <nav className="tabs">
        <button type="button" aria-pressed={tab === 'slide'} onClick={() => setTab('slide')}>{t.slide}</button>
        <button type="button" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>{t.questions}{view.questions.length > 0 && <b className="badge" key={view.questions.length}>{n(view.questions.length)}</b>}</button>
      </nav>
    </div>
  );
}

type Mine = NonNullable<AudienceView['mine']>;

/** The question is still being written. It turns into the real one as soon as the presenter brings it in. */
function Preparing({ slide }: { slide: Slide }) {
  const { t: { slide: t } } = useLanguage();
  return (
    <article className="respond">
      {slide.image && <img src={imageUrl(slide.image)} alt="" />}
      <h1 tabIndex={-1}>{slide.title || t.preparing}</h1>
      {slide.text && <p className="slide-body">{slide.text}</p>}
      {slide.title && <p className="notice calm">{t.preparing}</p>}
    </article>
  );
}

function Respond({ slide, step, ideas, asked, changed, mine, closed, online, refused, send }: { slide: Slide; step: number; ideas: NonNullable<AudienceView['ideas']>; asked: number; changed: boolean; mine: Mine; closed: boolean; online: boolean; refused: number; send: SendAnswer }) {
  const { t: { attend: t } } = useLanguage();
  return (
    <article className="respond">
      {changed && slide.kind !== 'CONTENT' && <p className="notice calm">{t.changed}</p>}
      {slide.image && <img src={imageUrl(slide.image)} alt="" />}
      {slide.title && <h1 tabIndex={-1}>{slide.title}</h1>}
      {slide.text && <p className="slide-body">{slide.text}</p>}
      {slide.kind === 'CONTENT' && !slide.title && !slide.text && <p>{t.look}</p>}
      {slide.kind === 'CHOICE' && <Pick slide={slide} asked={asked} mine={mine.picks} online={online} refused={refused} send={send} />}
      {slide.kind === 'SCALE' && <Rate slide={slide} asked={asked} mine={mine.ratings} send={send} />}
      {slide.kind === 'ELECTION' && <Ballot slide={slide} mine={mine.ballot} closed={closed} send={(ballot) => send({ t: 'answer', slide: slide.id, asked, ballot })}>{(sent) => <Received when={sent} />}</Ballot>}
      {slide.kind === 'WORDS' && <Write slide={slide} asked={asked} mine={mine.texts} send={send} max={3} />}
      {slide.kind === 'IDEAS' && step !== COLLECT && <IdeaBallot slide={slide} ideas={ideas} mine={mine.ballot} closed={closed} send={(vote) => send({ t: 'answer', slide: slide.id, asked, ...vote })}>{(sent) => <Received when={sent} />}</IdeaBallot>}
      {(slide.kind === 'OPEN' || (slide.kind === 'IDEAS' && step === COLLECT)) && <Write slide={slide} asked={asked} mine={mine.texts} send={send} max={5} />}
    </article>
  );
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function Pick({ slide, asked, mine, online, refused, send }: { slide: Slide; asked: number; mine: number[]; online: boolean; refused: number; send: SendAnswer }) {
  const { t: { attend: t } } = useLanguage();
  const [picks, setPicks] = useState(mine);
  const confirmed = JSON.stringify(mine);
  useEffect(() => setPicks(JSON.parse(confirmed)), [confirmed]);
  // Without a button nobody could send a single choice again
  useEffect(() => { if (refused && !slide.multiple) setPicks(JSON.parse(confirmed)); }, [refused, slide.multiple, confirmed]);
  useReconnect(online, () => { if (!slide.multiple && picks.length && !same(picks, mine)) submit(picks); });
  const submit = (next: number[]) => send({ t: 'answer', slide: slide.id, asked, picks: next });
  function toggle(i: number) {
    const next = slide.multiple ? (picks.includes(i) ? picks.filter((p) => p !== i) : [...picks, i].sort((a, b) => a - b)) : [i];
    setPicks(next);
    if (!slide.multiple) submit(next);
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(picks); }}>
      <fieldset>
        <legend>{slide.multiple ? t.pickMany : t.pickOne}</legend>
        {slide.options.map((option, i) => (
          <label key={i} className="choice"><input type={slide.multiple ? 'checkbox' : 'radio'} name="pick" checked={picks.includes(i)} onChange={() => toggle(i)} /><span>{option}</span></label>
        ))}
      </fieldset>
      {slide.multiple && <button className="btn primary big" disabled={!picks.length || same(picks, mine)}>{mine.length ? t.change : t.send}</button>}
      <Received when={mine.length > 0 && same(picks, mine)} />
    </form>
  );
}

function Rate({ slide, asked, mine, send }: { slide: Slide; asked: number; mine: (number | null)[]; send: SendAnswer }) {
  const { t: { attend: t } } = useLanguage();
  const [ratings, setRatings] = useState(mine);
  const confirmed = JSON.stringify(mine);
  const answered = mine.some((r) => r !== null);
  useEffect(() => { if (answered) setRatings(JSON.parse(confirmed)); }, [confirmed, answered]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); send({ t: 'answer', slide: slide.id, asked, ratings }); }}>
      {slide.options.map((statement, i) => (
        <fieldset key={i} className="rate">
          <legend>{statement}</legend>
          <div className="scale">
            {Array.from({ length: STEPS }, (_, s) => (
              <label key={s}><input type="radio" name={`rate${i}`} checked={ratings[i] === s + 1} onChange={() => setRatings((r) => r.with(i, s + 1))} /><span>{s + 1}</span></label>
            ))}
          </div>
          {(slide.low || slide.high) && <p className="ends"><span>{slide.low}</span><span>{slide.high}</span></p>}
        </fieldset>
      ))}
      <button className="btn primary big" disabled={ratings.every((r) => r === null) || same(ratings, mine)}>{answered ? t.change : t.send}</button>
      <Received when={answered && same(ratings, mine)} />
    </form>
  );
}

function Write({ slide, asked, mine, send, max }: { slide: Slide; asked: number; mine: string[]; send: SendAnswer; max: number }) {
  const { t: { attend: t } } = useLanguage();
  const word = slide.kind === 'WORDS';
  const [text, setText] = useState('');
  const left = max - mine.length;
  const typing = useTyping((on) => send({ t: 'typing', slide: slide.id, on }));
  function write(next: string) {
    setText(next);
    typing(!!next.trim());
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (send({ t: 'answer', slide: slide.id, asked, text })) write('');
  }
  return (
    <form onSubmit={submit}>
      {left > 0 && (
        <>
          <label className="field">{word ? t.word : t.answer}
            {word ? <input value={text} maxLength={40} autoComplete="off" enterKeyHint="send" onChange={(e) => write(e.target.value)} />
              : <textarea value={text} rows={3} maxLength={250} onChange={(e) => write(e.target.value)} />}
          </label>
          <button className="btn primary big" disabled={!text.trim()}>{t.send}</button>
        </>
      )}
      <p role="status">{left > 0 ? (word ? t.wordsLeft(left) : t.textsLeft(left)) : word ? t.wordsDone : t.textsDone}</p>
      {mine.length > 0 && <><h2>{t.sentText}</h2><ul className="sent">{mine.map((m) => <li key={m}>{m}</li>)}</ul></>}
    </form>
  );
}

const Received = ({ when }: { when: boolean }) => {
  const { t: { attend: t } } = useLanguage();
  return <p className="received" role="status">{when && <><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5l3.5 3.5 7.5-8" pathLength={1} /></svg>{t.sent}</>}</p>;
};

function Ask({ view, send }: { view: AudienceView; send: SendAnswer }) {
  const { t: { attend: t, slide }, n } = useLanguage();
  const list = useShuffle<HTMLUListElement>();
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (send({ t: 'ask', text })) setText('');
  }
  return (
    <>
      {view.qaOpen ? (
        <form onSubmit={submit}>
          <label className="field">{t.ask}
            <textarea value={text} rows={3} maxLength={300} aria-describedby="ask-hint" onChange={(e) => setText(e.target.value)} />
          </label>
          <p id="ask-hint">{t.askHint}</p>
          <button className="btn primary big" disabled={!text.trim()}>{t.submitQuestion}</button>
        </form>
      ) : <p className="notice calm">{t.closed}</p>}
      {!view.questions.length && <p className="faint">{t.noQuestions}</p>}
      <ul className="asked" ref={list}>
        {view.questions.map((q) => (
          <li key={q.id} className={q.answered ? 'done' : ''}>
            <span className="count" aria-label={slide.votes(q.votes)}><b key={q.votes}>{n(q.votes)}</b></span>
            <div>
              <p>{q.text}{q.mine && <span className="tag">{t.yours}</span>}{q.answered && <span className="tag">{t.done}</span>}</p>
              {!q.answered && <button type="button" className="btn" aria-pressed={q.voted} onClick={() => send({ t: 'vote', id: q.id, on: !q.voted })}>{q.voted ? t.supported : t.support}</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
