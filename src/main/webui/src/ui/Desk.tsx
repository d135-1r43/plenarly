import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { api, ApiError, signInAgain, LOGOUT } from '../api';
import { useLanguage } from '../i18n';
import { LanguageSelect } from './LanguageSelect';
import { LegalLinks } from './LegalLinks';

export const Logo = () => (
  <span className="logo">
    <svg viewBox="2 8 28 17" aria-hidden="true">
      <g className="outer"><circle cx="5" cy="22" r="2.4" /><circle cx="8.2" cy="14.2" r="2.4" /><circle cx="16" cy="11" r="2.4" /><circle cx="23.8" cy="14.2" r="2.4" /><circle cx="27" cy="22" r="2.4" /></g>
      <circle cx="11" cy="22" r="2.4" /><circle cx="16" cy="17.4" r="2.4" /><circle cx="21" cy="22" r="2.4" />
    </svg>
    Plenarly
  </span>
);

/** The frame for the pages where presenters work. `bar` replaces the main navigation. */
export function Desk({ bar, children }: { bar?: ReactNode; children: ReactNode }) {
  return (
    <div className="desk">
      <header className="deskbar">
        <Link className="home" to="/"><Logo /></Link>
        {bar ?? <MainBar />}
      </header>
      <main>{children}</main>
      {!bar && <LegalLinks />}
    </div>
  );
}

function MainBar() {
  const { t } = useLanguage();
  const [username, setUsername] = useState('');
  useEffect(() => { api.me().then((me) => setUsername(me.username), () => {}); }, []);
  return (
    <>
      <nav aria-label={t.nav.main}>
        <NavLink to="/decks">{t.nav.decks}</NavLink>
        <NavLink to="/sessions">{t.nav.sessions}</NavLink>
      </nav>
      <div className="account">
        <LanguageSelect />
        {username && <><span className="username" title={username}>{username}</span><a href={LOGOUT} onClick={() => remember(false)}>{t.nav.logOut}</a></>}
      </div>
    </>
  );
}

const KEY = 'plenarly.signedIn';
/** Only decides which buttons the landing page shows. */
export const remember = (signedIn: boolean) => (signedIn ? localStorage.setItem(KEY, 'yes') : localStorage.removeItem(KEY));
export const wasSignedIn = () => localStorage.getItem(KEY) === 'yes';

/** Runs requests: a lost session leads to the login, anything else ends up in `problem`. */
export function useAttempt() {
  const { t } = useLanguage();
  const [problem, setProblem] = useState('');
  async function attempt(what: string, work: () => Promise<unknown>) {
    setProblem('');
    try {
      await work();
    } catch (e) {
      if (e instanceof ApiError && e.signedOut) signInAgain();
      else setProblem(`${what} ${t.retry}`);
    }
  }
  return { problem, attempt };
}

export const Problem = ({ children }: { children: ReactNode }) => (children ? <p className="notice" role="alert">{children}</p> : null);

export function Confirm({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      <p>{text}</p>
      <form method="dialog">
        <button className="btn">{t.cancel}</button>
        <button className="btn danger" onClick={onConfirm}>{action}</button>
      </form>
    </dialog>
  );
}
