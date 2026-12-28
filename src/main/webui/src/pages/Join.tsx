import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useLanguage } from '../i18n';
import { Logo } from '../ui/Desk';
import { LanguageSelect } from '../ui/LanguageSelect';
import { LegalLinks } from '../ui/LegalLinks';

/** For everybody who can't scan the code. */
export default function Join() {
  const go = useNavigate();
  const { t: { join: t, retry } } = useLanguage();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');

  async function join(e: FormEvent) {
    e.preventDefault();
    try {
      if ((await api.exists(code)).exists) go(`/s/${code}`);
      else setProblem(t.unknown);
    } catch {
      setProblem(retry);
    }
  }

  return (
    <div className="phone">
      <header><Link className="home" to="/"><Logo /></Link><LanguageSelect /></header>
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
