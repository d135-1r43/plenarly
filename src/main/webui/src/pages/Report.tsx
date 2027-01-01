import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, complete, csvUrl, type Report as Data } from '../api';
import { useLanguage } from '../i18n';
import { Desk, Problem, useAttempt } from '../ui/Desk';
import { SlideView } from '../ui/SlideView';
import { useTitle } from '../ui/title';

export default function Report() {
  const { id = '' } = useParams();
  const { t: { report: t, sessions, present }, n, when } = useLanguage();
  const { problem, attempt } = useAttempt();
  const [data, setData] = useState<Data | null>(null);
  useTitle(data?.title);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    attempt(sessions.failed.load, async () => {
      try {
        setData(await api.report(id));
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) setGone(true);
        else throw e;
      }
    });
  }, [id, attempt, sessions.failed.load]);

  return (
    <Desk>
      <div className="page report">
        <Problem>{problem}</Problem>
        {gone && <div className="blankslate"><h1>{t.gone}</h1><Link className="btn" to="/sessions">{present.back}</Link></div>}
        {data && (
          <>
            <div className="pagehead">
              <div>
                <h1>{data.title}</h1>
                <p>{when(data.startedAt)}, {data.invited === null ? t.tookPart(data.people) : t.turnout(data.people, data.invited)}</p>
              </div>
              {data.running && <Link className="btn primary" to={`/present/${data.id}`}>{sessions.resume}</Link>}
              {!(data.running && data.invited !== null) && <a className="btn" href={csvUrl(data.id)} download>{t.csv}</a>}
            </div>
            {data.running && <p className="notice calm">{data.invited === null ? t.soFar : t.soFarInvited}</p>}
            {data.slides.filter((s) => s.slide.kind !== 'CONTENT' && complete(s.slide)).map(({ slide, results, answered, step }) => (
              <section key={slide.id} className="reported">
                <p className="where">{t.slide(data.slides.findIndex((s) => s.slide.id === slide.id) + 1)}</p>
                <SlideView slide={{ ...slide, image: null }} results={results} answered={answered} step={step ?? undefined} of={data.invited} whole />
              </section>
            ))}
            <section className="reported">
              <h2>{t.questions}</h2>
              {data.questions.length === 0 && <p>{t.noQuestions}</p>}
              <ul className="asked">
                {data.questions.map((q, i) => (
                  <li key={i}><span className="count">{n(q.votes)}</span><p>{q.text}{q.state !== 'OPEN' && <span className="tag">{q.state === 'ANSWERED' ? t.answered : t.hidden}</span>}</p></li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </Desk>
  );
}
