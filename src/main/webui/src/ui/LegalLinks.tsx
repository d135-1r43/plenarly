import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n';

/** On every page that people can reach without an account, and in the frame of the others. */
export function LegalLinks() {
  const { t: { legal: t } } = useLanguage();
  return <footer className="legallinks"><Link to="/impressum">{t.imprint}</Link><Link to="/datenschutz">{t.privacy}</Link></footer>;
}
