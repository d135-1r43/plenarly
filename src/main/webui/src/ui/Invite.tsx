import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { useLanguage } from '../i18n';
import { addressesIn } from './addresses';
import { Problem, useAttempt } from './Desk';

const SHOWN = 3;

/** One big field for any list of addresses, and right below what became of it. */
function Addresses({ text, onChange, left }: { text: string; onChange: (text: string) => void; left: number }) {
  const { t: { invite: t } } = useLanguage();
  const { emails, doubles, unclear } = useMemo(() => addressesIn(text), [text]);
  return (
    <>
      <label className="field">{t.addresses}
        <textarea className="addresses" value={text} rows={9} autoFocus spellCheck={false} autoComplete="off" placeholder={t.example} aria-describedby="addresses-hint" onChange={(e) => onChange(e.target.value)} />
      </label>
      <p id="addresses-hint" className="faint">{t.hint}</p>
      <p className="recognised" role="status"><strong>{t.recognised(emails.length)}</strong>{doubles > 0 && <span>{t.doubles(doubles)}</span>}</p>
      {unclear.length > 0 && (
        <div className="notice"><p>{t.unclear(unclear.length)}</p>
          <ul>{unclear.slice(0, SHOWN).map((line, i) => <li key={i}>{line.slice(0, 80)}</li>)}{unclear.length > SHOWN && <li>…</li>}</ul>
        </div>
      )}
      {emails.length > left && <p className="notice">{t.tooMany(left)}</p>}
    </>
  );
}

/** Asked before every session: is the code enough, or are only some people invited? */
export function OpenSession({ unfinished, onOpen, onClose }: { unfinished: boolean; onOpen: (emails?: string[]) => Promise<void>; onClose: () => void }) {
  const { t } = useLanguage();
  const { t: { invite, decks } } = useLanguage();
  const { problem, attempt } = useAttempt();
  const [only, setOnly] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState<{ available: boolean; left: number } | null>(null);
  const [unknown, setUnknown] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    api.allowance().then(setAllowed, () => setUnknown(true));
  }, []);
  const { emails } = useMemo(() => addressesIn(text), [text]);
  const left = allowed?.left ?? 0;

  return (
    <dialog ref={dialog} className="wide" onClose={onClose} aria-labelledby="open-title">
      <form onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await attempt(decks.failed.open, () => onOpen(only ? emails : undefined));
        setBusy(false);
      }}>
        <h2 id="open-title">{invite.who}</h2>
        <div className="access">
          <label><input type="radio" name="who" checked={!only} onChange={() => setOnly(false)} /><span><strong>{invite.everybody}</strong>{invite.everybodyText}</span></label>
          <label><input type="radio" name="who" checked={only} disabled={!allowed?.available} onChange={() => setOnly(true)} /><span><strong>{invite.only}</strong>{unknown ? `${t.loadFailed} ${t.retry}` : allowed && !allowed.available ? invite.unavailable : invite.onlyText}</span></label>
        </div>
        {only && <Addresses text={text} onChange={setText} left={left} />}
        {unfinished && <p className="notice calm">{invite.unfinished}</p>}
        <Problem>{problem}</Problem>
        <div className="actions">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="btn primary" disabled={busy || (only && (!emails.length || emails.length > left))}>{only ? invite.submit(emails.length) : decks.present}</button>
        </div>
      </form>
    </dialog>
  );
}

/** While the session runs: whoever was forgotten, and mails that didn't go out. */
export function InviteMore({ session, failed, onClose }: { session: number; failed: number; onClose: () => void }) {
  const { t } = useLanguage();
  const { t: { invite } } = useLanguage();
  const { problem, attempt } = useAttempt();
  const [text, setText] = useState('');
  const [left, setLeft] = useState(Infinity);
  const [undelivered, setUndelivered] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    api.allowance().then((a) => setLeft(a.left), () => {});
  }, []);
  useEffect(() => { api.undelivered(session).then((u) => setUndelivered(u.failed), () => {}); }, [session, failed]);
  const { emails } = useMemo(() => addressesIn(text), [text]);
  const finish = (work: () => Promise<unknown>) => attempt(invite.failed, async () => {
    await work();
    dialog.current?.close();
  });

  return (
    <dialog ref={dialog} className="wide" onClose={onClose} aria-labelledby="more-title">
      <form onSubmit={(e) => { e.preventDefault(); finish(() => api.invite(session, emails)); }}>
        <h2 id="more-title">{invite.more}</h2>
        <p>{invite.moreText}</p>
        {undelivered.length > 0 && (
          <div className="notice"><p>{invite.undelivered(undelivered.length)}</p>
            <ul>{undelivered.map((email) => <li key={email}>{email}</li>)}</ul>
            <button type="button" className="btn" onClick={() => finish(() => api.retryInvitations(session))}>{invite.retry}</button>
          </div>
        )}
        <Addresses text={text} onChange={setText} left={left} />
        <Problem>{problem}</Problem>
        <div className="actions">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button className="btn primary" disabled={!emails.length || emails.length > left}>{invite.submit(emails.length)}</button>
        </div>
      </form>
    </dialog>
  );
}
