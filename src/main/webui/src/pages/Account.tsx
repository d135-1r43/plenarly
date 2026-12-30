import { useEffect, useState } from 'react';
import { api, passwordUrl, type Me } from '../api';
import { useLanguage } from '../i18n';
import { Avatar, Desk, Problem, useAttempt } from '../ui/Desk';
import { LanguageSelect } from '../ui/LanguageSelect';
import { useTitle } from '../ui/title';

export default function Account() {
  const { t: { account: t, language } } = useLanguage();
  useTitle(t.title);
  const { problem, attempt } = useAttempt();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { attempt(t.failed, async () => setMe(await api.me())); }, [attempt, t.failed]);

  return (
    <Desk>
      <div className="page profile">
        <div className="pagehead"><h1>{t.title}</h1></div>
        <Problem>{problem}</Problem>
        {me && (
          <>
            <section>
              <h2>{t.profile}</h2>
              <div className="who"><Avatar name={me.username} /><p><strong>{me.username}</strong>{me.email && <span>{me.email}</span>}</p></div>
            </section>
            <section>
              <h2>{t.settings}</h2>
              <div className="setting"><div><h3>{language.label}</h3><p>{t.languageText}</p></div><LanguageSelect /></div>
              <div className="setting"><div><h3>{t.password}</h3><p>{t.passwordText}</p></div><a className="btn" href={passwordUrl()}>{t.changePassword}</a></div>
            </section>
          </>
        )}
      </div>
    </Desk>
  );
}
