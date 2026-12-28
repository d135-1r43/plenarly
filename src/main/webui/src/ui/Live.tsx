import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, signInAgain, spaced, type Changes, type Past, type SessionSummary } from '../api';
import { useLanguage } from '../i18n';
import { Confirm, Problem, useAttempt } from './Desk';

const EVERY_MS = 4000;

/**
 * The running session of this presentation, if there is one. `saved` changes with every saved version. Slides that people have
 * seen or answered are locked, until the presenter agrees to lose the answers.
 */
export function useLive(deck: number, saved: number) {
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [changes, setChanges] = useState<Changes | null>(null);
  const [released, setReleased] = useState<string[]>([]);

  useEffect(() => {
    const wanted = Number(new URLSearchParams(location.search).get('live'));
    api.sessions().then((all) => {
      const running = all.filter((s) => s.running && s.deckId === deck);
      setSession(running.find((s) => s.id === wanted) ?? running[0] ?? null);
    }, () => {});
  }, [deck]);

  const id = session?.id;
  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      setChanges(await api.changes(id));
    } catch (e) {
      if (!(e instanceof ApiError)) return;
      if (e.signedOut) signInAgain();
      // Over in the meantime
      else if (e.status === 409 || e.status === 404) setSession(null);
    }
  }, [id]);
  // Again and again, because the presentation moves on while somebody edits
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, EVERY_MS);
    return () => clearInterval(timer);
  }, [refresh, saved]);

  return {
    session, changes, released, refresh,
    release: (slides: string[]) => setReleased((r) => [...new Set([...r, ...slides])]),
    relock: () => setReleased([]),
    locked: (slide: string): Past | undefined => (session && !released.includes(slide) ? changes?.past.find((p) => p.slide === slide) : undefined),
  };
}
type LiveState = ReturnType<typeof useLive>;

/** The audience gets changes when the presenter says so, not while they type. */
export function LiveBar({ live, ready, flush }: { live: LiveState; ready: boolean; flush: () => Promise<boolean> }) {
  const { t: { live: t } } = useLanguage();
  const [refused, setRefused] = useState<Past[]>([]);
  const { problem, attempt } = useAttempt();
  const { session, changes, released } = live;
  if (!session) return null;
  const bringIn = (discard: string[]) => attempt(t.failed, async () => {
    if (!(await flush())) throw new Error('Not saved');
    const answer = await api.bringIn(session.id, discard);
    setRefused(answer.refused);
    if (!answer.refused.length) live.relock();
    await live.refresh();
  });
  const pending = !!changes?.pending;
  return (
    <>
      <div className="livebar">
        <p role="status"><strong>{session.invited === null ? t.runningAs(spaced(session.code)) : t.running}</strong>{!ready ? t.unfinished : pending ? t.pending : t.current}</p>
        <Link className="btn quiet" to={`/present/${session.id}`}>{t.stage}</Link>
        <button type="button" className="btn call" disabled={!pending || !ready} onClick={() => bringIn(released)}>{t.bringIn}</button>
      </div>
      <Problem>{problem}</Problem>
      {refused.length > 0 && (
        <Confirm title={t.sure} text={refused.map((p) => t.past(p.title, p.people)).join(' ')} action={t.confirm}
          onClose={() => setRefused([])} onConfirm={() => bringIn([...released, ...refused.map((p) => p.slide)])} />
      )}
    </>
  );
}

/** Above the settings of a slide from the past. */
export function Locked({ past, onRelease }: { past: Past; onRelease: () => void }) {
  const { t: { live: t } } = useLanguage();
  const [asking, setAsking] = useState(false);
  return (
    <div className="locked">
      <p>{t.locked(past.people)}</p>
      <button type="button" className="btn" onClick={() => setAsking(true)}>{t.release}</button>
      {asking && <Confirm title={t.sure} text={t.past(past.title, past.people)} action={t.confirm} onClose={() => setAsking(false)} onConfirm={onRelease} />}
    </div>
  );
}
