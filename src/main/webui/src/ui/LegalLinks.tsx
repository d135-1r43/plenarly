import { Link } from 'react-router-dom';
import { switchLanguage, useLanguage } from '../i18n';

/**
 * On every page that people can reach without an account, and in the frame of the others.
 * Visitors also switch the language here; presenters do that in their account menu.
 */
export function LegalLinks({ account = false }: { account?: boolean }) {
  const { lang, t: { legal: t } } = useLanguage();
  const [other, name] = lang === 'de' ? ['en', 'English'] : ['de', 'Deutsch'];
  return (
    <footer className="legallinks">
      <Link to="/impressum">{t.imprint}</Link><Link to="/datenschutz">{t.privacy}</Link>
      {!account && <button type="button" lang={other} onClick={switchLanguage}>{name}</button>}
    </footer>
  );
}
