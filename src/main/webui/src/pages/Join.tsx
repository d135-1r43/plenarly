import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useLanguage } from '../i18n';
import { Logo } from '../ui/Desk';
import { LegalLinks } from '../ui/LegalLinks';
import { useTitle } from '../ui/title';

/** For everybody who can't scan the code. */
export default function Join() {
  const go = useNavigate();
  const { t: { join: t, retry } } = useLanguage();
  useTitle(t.title);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');

  async function join(e: FormEvent) {
    e.preventDefault();
    try {
      if ((await api.exists(code)).exists) go(`/s/${code}`);
      else setProblem(t.unknown);
    } catch (e) {
      setProblem(e instanceof ApiError && e.status === 429 ? t.tooMany : retry);
    }
  }

  return (
    <div className="phone joining">
      <header><Link className="home" to="/"><Logo /></Link></header>
      <main>
        <form className="joinform" onSubmit={join}>
          <h1>{t.title}</h1>
          <label htmlFor="code">{t.code}</label>
          <input id="code" inputMode="numeric" autoComplete="off" autoFocus placeholder="000000" value={code} aria-describedby="join-problem"
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setProblem(''); }} />
          <p id="join-problem" className={problem ? 'notice' : ''} role="alert">{problem}</p>
          <button className="btn primary big" disabled={code.length < 6}>{t.submit}</button>
        </form>
      </main>
      <LegalLinks />
    </div>
  );
}
