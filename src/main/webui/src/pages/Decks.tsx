import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, blankSlide, type DeckSummary } from '../api';
import { useLanguage } from '../i18n';
import { Confirm, Desk, Problem, remember, useAttempt } from '../ui/Desk';
import { OpenSession } from '../ui/Invite';
import { useTitle } from '../ui/title';

/** As many as the server allows. */
const MOST = 500;

export default function Decks() {
  const go = useNavigate();
  const { t: { decks: t, nav, editor }, n, when } = useLanguage();
  useTitle(nav.decks);
  const { problem, attempt } = useAttempt();
  const [decks, setDecks] = useState<DeckSummary[] | null>(null);
  const [doomed, setDoomed] = useState<DeckSummary | null>(null);
  const [opening, setOpening] = useState<DeckSummary | null>(null);
  const load = async () => setDecks(await api.decks());
  useEffect(() => { attempt(t.failed.load, async () => { setDecks(await api.decks()); remember(true); }); }, [attempt, t.failed.load]);

  const full = !!decks && decks.length >= MOST;
  const create = () => attempt(t.failed.create, async () => go(`/decks/${(await api.createDeck({ title: '', slides: [blankSlide('CHOICE')] })).id}`));

  return (
    <Desk>
      <div className="page">
        <div className="pagehead">
          <h1>{nav.decks}</h1>
          {!!decks?.length && <button type="button" className="btn primary" disabled={full} onClick={create}>{t.create}</button>}
        </div>
        <Problem>{problem}</Problem>
        {full && <p className="notice calm">{t.full(MOST)}</p>}
        {decks?.length === 0 && (
          <div className="blankslate">
            <h2>{t.none}</h2>
            <p>{t.noneText}</p>
            <button type="button" className="btn primary" onClick={create}>{t.create}</button>
          </div>
        )}
        {!!decks?.length && (
          <table>
            <thead><tr><th>{t.name}</th><th>{t.slides}</th><th>{t.edited}</th><th><span className="unseen">{t.actions}</span></th></tr></thead>
            <tbody>
              {decks.map((d) => {
                const title = d.title || t.untitled;
                return (
                  <tr key={d.id}>
                    <td><Link to={`/decks/${d.id}`}>{title}</Link></td>
                    <td data-label={t.slides}>{n(d.slideCount)}{!d.ready && <span className="tag">{t.incomplete}</span>}</td>
                    <td data-label={t.edited}>{when(d.updatedAt)}</td>
                    <td className="rowactions">
                      <button type="button" className="btn" disabled={full} aria-label={`${t.duplicate}: ${title}`} onClick={() => attempt(t.failed.duplicate, async () => { await api.copyDeck(d.id); await load(); })}>{t.duplicate}</button>
                      <button type="button" className="btn" aria-label={`${t.remove}: ${title}`} onClick={() => setDoomed(d)}>{t.remove}</button>
                      <button type="button" className="btn primary" disabled={!d.slideCount} title={d.slideCount ? undefined : editor.empty} aria-label={`${t.present}: ${title}`}
                        onClick={() => setOpening(d)}>{t.present}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {opening && <OpenSession unfinished={!opening.ready} onClose={() => setOpening(null)} onOpen={async (emails) => go(`/present/${(await api.open(opening.id, emails)).id}`)} />}
      {doomed && (
        <Confirm title={t.sure(doomed.title || t.untitled)} text={t.sureText} action={t.remove} onClose={() => setDoomed(null)}
          onConfirm={() => attempt(t.failed.remove, async () => { await api.deleteDeck(doomed.id); await load(); })} />
      )}
    </Desk>
  );
}
