import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type SessionSummary } from '../api';
import { useLanguage } from '../i18n';
import { Confirm, Desk, Problem, useAttempt } from '../ui/Desk';
import { useTitle } from '../ui/title';

export default function Sessions() {
  const { t: { sessions: t, nav, decks }, n, when } = useLanguage();
  useTitle(nav.sessions);
  const { problem, attempt } = useAttempt();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [doomed, setDoomed] = useState<SessionSummary | null>(null);
  const load = async () => setSessions(await api.sessions());
  useEffect(() => { attempt(t.failed.load, async () => setSessions(await api.sessions())); }, [attempt, t.failed.load]);

  return (
    <Desk>
      <div className="page">
        <div className="pagehead"><h1>{nav.sessions}</h1></div>
        <Problem>{problem}</Problem>
        {sessions?.length === 0 && (
          <div className="blankslate"><h2>{t.none}</h2><p>{t.noneText}</p><Link className="btn primary" to="/decks">{t.toDecks}</Link></div>
        )}
        {!!sessions?.length && (
          <table>
            <thead><tr><th>{t.name}</th><th>{t.started}</th><th>{t.people}</th><th><span className="unseen">{decks.actions}</span></th></tr></thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td><Link to={`/sessions/${s.id}`}>{s.title}</Link>{s.running && <span className="tag on">{t.running}</span>}</td>
                  <td data-label={t.started}>{when(s.startedAt)}</td>
                  <td data-label={t.people}>{s.invited === null ? n(s.people) : t.of(s.people, s.invited)}</td>
                  <td className="rowactions">
                    <button type="button" className="btn" aria-label={`${t.remove}: ${s.title}`} onClick={() => setDoomed(s)}>{t.remove}</button>
                    {s.running
                      ? <Link className="btn primary" to={`/present/${s.id}`}>{t.resume}</Link>
                      : <Link className="btn" to={`/sessions/${s.id}`} aria-label={`${t.results}: ${s.title}`}>{t.results}</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {doomed && (
        <Confirm title={t.sure(doomed.title)} text={t.sureText} action={t.remove} onClose={() => setDoomed(null)}
          onConfirm={() => attempt(t.failed.remove, async () => { await api.deleteSession(doomed.id); await load(); })} />
      )}
    </Desk>
  );
}
