import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api, ApiError, complete, signInAgain, spaced, type PresenterDesk, type PresenterView } from '../api';
import { useLanguage } from '../i18n';
import { useRoom, type FromPresenter, type Send } from '../room';
import { Bots } from '../ui/Bots';
import { Confirm, Failed } from '../ui/Desk';
import { Hall } from '../ui/Hall';
import { COLLECT, RANKING, VOTE } from '../ui/Ideas';
import { InviteMore } from '../ui/Invite';
import { useShuffle } from '../ui/motion';
import { SlideView } from '../ui/SlideView';
import { useTitle } from '../ui/title';

/** The big screen. It is also where the presenter steers, by keyboard, clicker or the bar at the bottom. */
export default function Present() {
  const { id = '' } = useParams();
  const go = useNavigate();
  const { t: { present: t } } = useLanguage();
  const [desk, setDesk] = useState<PresenterDesk | null>(null);
  const [trouble, setTrouble] = useState<'gone' | 'failed' | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    api.session(id).then((d) => (d.running ? setDesk(d) : go(`/sessions/${id}`, { replace: true })), (e) => {
      if (e instanceof ApiError && e.signedOut) signInAgain();
      else setTrouble(e instanceof ApiError && e.status === 404 ? 'gone' : 'failed');
    });
  }, [id, go, tries]);
  const hello = useMemo(() => (desk ? { t: 'present' as const, key: desk.presenterKey } : null), [desk]);
  const { view, problem, ended, online, send } = useRoom<PresenterView, FromPresenter>(desk?.code, hello);
  useTitle(view?.title);
  // While this computer slept, the session may have ended without a word
  const over = ended || problem?.reason === 'no-session' || problem?.reason === 'over';
  useEffect(() => { if (over) go(`/sessions/${id}`, { replace: true }); }, [over, id, go]);

  if (trouble === 'failed') return <main className="stage lonely"><Failed again={() => { setTrouble(null); setTries((x) => x + 1); }} /></main>;
  if (trouble) return <main className="stage lonely"><h1>{t.gone}</h1><Link className="btn call" to="/sessions">{t.back}</Link></main>;
  if (!desk || !view) return <main className="stage lonely">{desk && !online && <Offline />}</main>;
  return <Stage desk={desk} view={view} online={online} refused={!!problem} send={send} />;
}

/** Before the first slide. Usually the connection is there at once, so this waits a moment. */
function Offline() {
  const { t: { present: t } } = useLanguage();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 2000);
    return () => clearTimeout(timer);
  }, []);
  return late && <p role="alert">{t.offline}</p>;
}

/** After a mouse click the keys belong to the slides again. Otherwise space would press the same button once more. */
const letGo = (e: MouseEvent) => {
  if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
};

function Stage({ desk, view, online, refused, send }: { desk: PresenterDesk; view: PresenterView; online: boolean; refused: boolean; send: Send<FromPresenter> }) {
  const { t: { present: t }, n } = useLanguage();
  const [asking, setAsking] = useState(false);
  const [ending, setEnding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const idle = useIdle();
  const { index, total, slide } = view;
  const waiting = !!slide && !complete(slide);
  const steps = slide?.kind === 'IDEAS' && !waiting;
  const last = index >= total - 1 && !(steps && view.step < RANKING);
  // Quick key presses count from where the last one led, not from what the server has confirmed
  const target = useRef(index);
  useEffect(() => { target.current = index; }, [index]);

  const turn = useCallback((by: number) => {
    // The server knows whether the next slide has steps to go through first
    if (by > 0) return void send({ t: 'next' });
    const back = Math.max(-1, target.current - 1);
    if (back !== target.current && send({ t: 'go', index: back })) target.current = back;
  }, [send]);
  const toStep = (step: number) => send({ t: 'step', slide: slide!.id, index: step });
  const reveal = useCallback(() => { if (slide?.hideResults && !waiting && !(slide.kind === 'IDEAS' && view.step !== COLLECT)) send({ t: 'reveal', on: !view.revealed }); }, [send, slide, waiting, view.revealed, view.step]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || ending || inviting) return;
      const on = e.target as HTMLElement;
      if (on.closest('input, textarea, select') && !['PageUp', 'PageDown'].includes(e.key)) return;
      if (on.closest('button, a, summary') && [' ', 'Enter'].includes(e.key)) return;
      const action = {
        ArrowRight: () => turn(1), PageDown: () => turn(1), ' ': () => turn(1), Enter: () => turn(1), ArrowLeft: () => turn(-1), PageUp: () => turn(-1),
        r: reveal, q: () => setAsking((a) => !a), f: fullscreen,
      }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (action) {
        e.preventDefault();
        action();
      }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [turn, reveal, ending, inviting]);

  const address = desk.joinBase.replace(/^https?:\/\//, '');
  const open = view.questions.filter((q) => !q.answered).length;
  return (
    <main className={`stage ${idle && !ending && !inviting ? 'idle' : ''} ${asking ? 'asking' : ''}`}>
      <header className="stagehead">
        <span className="stagetitle">{view.title}</span>
        {slide && view.invited !== null && <span className="joinline">{t.invitedOnly} <strong>{t.present(view.people, view.invited)}</strong></span>}
        {slide && view.invited === null && <span className="joinline">{address}/join <strong>{spaced(view.code)}</strong></span>}
      </header>

      <div className="stagebody" onClick={letGo}>
        {slide
          ? <div className="screen" key={slide.id}><div className="screen-inner">
              <SlideView slide={slide} results={view.results} answered={view.answered} of={view.of} typing={view.typing} step={view.step} waiting={waiting}
                onHide={(what) => send('id' in what ? { t: 'hide-text', id: what.id } : { t: 'hide-word', slide: slide.id, text: what.word })} />
            </div></div>
          : view.invited !== null ? <InvitedLobby view={view} invited={view.invited} onInvite={() => setInviting(true)} />
          : <Lobby view={view} address={address} url={`${desk.joinBase}/s/${view.code}`} />}
        {asking && <Questions view={view} send={send} onClose={() => setAsking(false)} />}
      </div>

      {!online && <p className="offline" role="alert">{t.offline}</p>}
      {online && refused && <p className="offline" role="alert">{t.refused}</p>}
      <footer className="controls" title={t.keys} onClick={letGo}>
        <button type="button" className="btn quiet icon" disabled={index < 0} aria-label={index === 0 ? t.lobby : t.previous} title={index === 0 ? t.lobby : t.previous} onClick={() => turn(-1)}><Arrow back /></button>
        <span className="position">{index < 0 ? t.lobby : `${n(index + 1)} / ${n(total)}`}</span>
        {index < 0
          ? <button type="button" className="btn call" onClick={() => turn(1)}>{t.start}</button>
          : <button type="button" className="btn quiet icon" disabled={last} aria-label={t.next} title={t.next} onClick={() => turn(1)}><Arrow /></button>}
        {steps && view.step < RANKING && <button type="button" className="btn call" onClick={() => toStep(view.step + 1)}>{view.step === COLLECT ? t.startVote : t.showRanking}</button>}
        {steps && view.step > COLLECT && <button type="button" className="btn quiet" onClick={() => toStep(view.step - 1)}>{view.step === VOTE ? t.collectMore : t.reopenVote}</button>}
        {slide?.hideResults && !waiting && slide.kind !== 'CONTENT' && !(steps && view.step !== COLLECT) && <button type="button" className={`btn ${view.revealed || steps ? 'quiet' : 'call'}`} onClick={reveal}>{slide.kind === 'ELECTION' ? (view.revealed ? t.reopenElection : t.closeElection) : view.revealed ? t.conceal : t.reveal}</button>}
        <span className="gap" />
        {desk.deckId !== null && <a className={`btn ${waiting ? 'call' : 'quiet'}`} href={`/decks/${desk.deckId}?live=${desk.id}${slide ? `&slide=${slide.id}` : ''}`} target="plenarly-editor" title={t.editText}>{t.edit}</a>}
        {import.meta.env.DEV && view.invited === null && <Bots send={send} />}
        <span className="position">{view.invited === null ? t.seated(view.people) : t.present(view.people, view.invited)}</span>
        <button type="button" className="btn quiet" aria-expanded={asking} onClick={() => setAsking(!asking)}>{t.questions}{open > 0 && <b className="badge" key={open}>{n(open)}</b>}</button>
        <button type="button" className="btn quiet" onClick={fullscreen}>{t.fullscreen}</button>
        <button type="button" className="btn quiet" onClick={() => setEnding(true)}>{t.end}</button>
      </footer>
      {inviting && <InviteMore session={desk.id} failed={view.mails?.failed ?? 0} onClose={() => setInviting(false)} />}
      {ending && <Confirm title={t.sure} text={t.sureText} action={t.confirm} onClose={() => setEnding(false)} onConfirm={() => send({ t: 'end' })} />}
    </main>
  );
}

function Lobby({ view, address, url }: { view: PresenterView; address: string; url: string }) {
  const { t: { present: t } } = useLanguage();
  // There is always some room left
  const seats = Math.max(80, Math.ceil((view.people * 1.2) / 40) * 40);
  return (
    <div className="lobby">
      <div className="invite">
        <div className="qr"><QRCodeSVG value={url} size={512} marginSize={2} title={t.qr} /></div>
        <p>{t.joinAt} <strong>{address}/join</strong></p>
        <p className="bigcode" aria-label={`${t.code} ${view.code}`}>{spaced(view.code)}</p>
      </div>
      <Hall total={seats} groups={[{ name: 'taken', count: view.people }]} label={t.seated(view.people)}><span>{t.seated(view.people)}</span></Hall>
    </div>
  );
}

/** Without a code, because it would let nobody in. No addresses either: this is on the big screen. */
function InvitedLobby({ view, invited, onInvite }: { view: PresenterView; invited: number; onInvite: () => void }) {
  const { t: { present: t } } = useLanguage();
  const { pending = 0, sent = 0, failed = 0 } = view.mails ?? {};
  return (
    <div className="lobby">
      <div className="invite personal">
        <h1>{t.invitedOnly}</h1>
        <p>{t.personalLink}</p>
        <p role="status">{pending > 0 ? t.sending(sent, invited) : t.sentAll(sent)}</p>
        {failed > 0 && <p className="notice">{t.undelivered(failed)}</p>}
        <button type="button" className="btn quiet" onClick={onInvite}>{failed > 0 ? t.checkMails : t.inviteMore}</button>
      </div>
      <Hall total={invited} groups={[{ name: 'taken', count: view.people }]} label={t.present(view.people, invited)}><span>{t.present(view.people, invited)}</span></Hall>
    </div>
  );
}

function Questions({ view, send, onClose }: { view: PresenterView; send: Send<FromPresenter>; onClose: () => void }) {
  const { t: { present: t, slide }, n } = useLanguage();
  const list = useShuffle<HTMLUListElement>();
  const mark = (id: number, state: 'OPEN' | 'ANSWERED' | 'HIDDEN') => send({ t: 'mark', id, state });
  return (
    <aside className="questions" aria-label={t.questions}>
      <div className="questionshead"><h2>{t.questions}</h2><button type="button" className="btn quiet" onClick={onClose}>{t.close}</button></div>
      <label className="check"><input type="checkbox" checked={view.qaOpen} onChange={(e) => send({ t: 'qa', on: e.target.checked })} />{t.acceptQuestions}</label>
      {!view.questions.length && <p className="faint">{view.qaOpen ? t.noQuestions : t.closed}</p>}
      <ul className="asked" ref={list}>
        {view.questions.map((q) => (
          <li key={q.id} className={q.answered ? 'done' : ''}>
            <span className="count" aria-label={slide.votes(q.votes)}><b key={q.votes}>{n(q.votes)}</b></span>
            <div>
              <p>{q.text}{q.answered && <span className="tag">{t.done}</span>}</p>
              <div className="moderate">
                <button type="button" onClick={() => mark(q.id, q.answered ? 'OPEN' : 'ANSWERED')}>{q.answered ? t.reopen : t.answered}</button>
                <button type="button" onClick={() => mark(q.id, 'HIDDEN')}>{t.hide}</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

const Arrow = ({ back }: { back?: boolean }) => <svg viewBox="0 0 10 10" aria-hidden="true"><path d={back ? 'M6.5 1.5L3 5l3.5 3.5' : 'M3.5 1.5L7 5 3.5 8.5'} /></svg>;

function fullscreen() {
  (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
}

/** In full screen the controls step aside until the mouse moves. */
function useIdle() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(!!document.fullscreenElement), 3000);
    };
    const events = ['pointermove', 'pointerdown', 'focusin'];
    events.forEach((e) => addEventListener(e, wake));
    document.addEventListener('fullscreenchange', wake);
    return () => {
      clearTimeout(timer);
      events.forEach((e) => removeEventListener(e, wake));
      document.removeEventListener('fullscreenchange', wake);
    };
  }, []);
  return idle;
}
