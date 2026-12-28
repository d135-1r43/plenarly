import { prefer, useLanguage, type Preference } from '../i18n';

/** Follows the browser until somebody picks a language here. This browser remembers the choice. */
export function LanguageSelect() {
  const { preference, t } = useLanguage();
  return (
    <select className="language" aria-label={t.language.label} value={preference} onChange={(e) => prefer(e.target.value as Preference)}>
      <option value="auto">{t.language.auto}</option>
      <option value="de" lang="de">Deutsch</option>
      <option value="en" lang="en">English</option>
    </select>
  );
}
