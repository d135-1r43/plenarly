import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, type Operator } from '../api';
import { useLanguage } from '../i18n';
import { Logo } from '../ui/Desk';
import { ContactForm } from '../ui/ContactForm';
import { LegalLinks } from '../ui/LegalLinks';
import { useTitle } from '../ui/title';

/** Change it together with the text of the privacy policy. */
const AS_OF = '2026-12-30';

function Paper({ title, children }: { title: string; children: (operator: Operator) => ReactNode }) {
  const { t: { legal: t, retry } } = useLanguage();
  useTitle(title);
  const [operator, setOperator] = useState<Operator | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api.operator().then(setOperator, () => setFailed(true)); }, []);
  useEffect(() => { scrollTo(0, 0); }, []);
  return (
    <div className="paper">
      <header className="sitenav"><Link className="home" to="/"><Logo /></Link></header>
      <main>
        <h1>{title}</h1>
        {failed && <p className="notice" role="alert">{retry}</p>}
        {operator && !(operator.name && operator.address && operator.email) && <p className="notice" role="alert">{t.missing}</p>}
        {operator && children(operator)}
      </main>
      <LegalLinks />
    </div>
  );
}

const Address = ({ of }: { of: Operator }) => (
  <address>{[of.name, ...(of.address ?? '').split(',')].map((line, i) => line?.trim() && <span key={i}>{line.trim()}</span>)}</address>
);
const Mail = ({ of }: { of: Operator }) => (of.email ? <a href={`mailto:${of.email}`}>{of.email}</a> : null);

export function Imprint() {
  const { t: { legal: t, contact } } = useLanguage();
  return (
    <Paper title={t.imprint}>
      {(o) => (
        <>
          <h2>{t.provider}</h2>
          <Address of={o} />
          {o.representative && <p>{t.representative}: {o.representative}</p>}
          <h2>{t.contact}</h2>
          <p>{t.email}: <Mail of={o} />{o.phone && <><br />{t.phone}: <a href={`tel:${o.phone.replace(/[^\d+]/g, '')}`}>{o.phone}</a></>}</p>
          {o.contactForm && <><h2>{contact.title}</h2><ContactForm /></>}
          {o.register && <><h2>{t.register}</h2><p>{o.register}</p></>}
          {o.vatId && <><h2>{t.vatId}</h2><p>{o.vatId}</p></>}
        </>
      )}
    </Paper>
  );
}

export function Privacy() {
  const { t: { legal: t }, lang } = useLanguage();
  const date = new Date(`${AS_OF}T12:00`).toLocaleDateString(lang, { dateStyle: 'long' });
  return <Paper title={t.privacy}>{(o) => <>{lang === 'de' ? <German of={o} /> : <English of={o} />}<p className="faint">{t.asOf} {date}</p></>}</Paper>;
}

const German = ({ of: o }: { of: Operator }) => (
  <>
    <h2>Das Wichtigste</h2>
    <ul>
      <li>Wer an einer Sitzung teilnimmt, braucht kein Konto und gibt weder Namen noch E-Mail-Adresse an.</li>
      <li>Es gibt keine Werbung, keine Besucherstatistik und keine Inhalte von fremden Servern. Auch die Schriften liegen bei uns.</li>
      <li>Cookies und Browserspeicher nutzen wir nur für das, was ohne sie nicht funktioniert.</li>
    </ul>

    <h2>Verantwortlich</h2>
    <Address of={o} />
    <p><Mail of={o} /></p>
    {o.dataProtectionOfficer && <p>Datenschutzbeauftragte Person: {o.dataProtectionOfficer}</p>}

    <h2>Wenn Sie die Website öffnen</h2>
    <p>Ihr Browser übermittelt dabei Ihre IP-Adresse, die aufgerufene Adresse und Angaben zu Browser und Sprache. Das ist nötig, um Ihnen die Seite zu schicken. {o.accessLog ? 'Unser Server protokolliert diese Angaben mit dem Zeitpunkt, damit wir Fehler und Angriffe erkennen. Die Protokolle haben eine feste Höchstgröße, die ältesten Einträge werden automatisch gelöscht.' : 'Zugriffsprotokolle führen wir nicht.'} Rechtsgrundlage ist unser berechtigtes Interesse, die Website sicher bereitzustellen (Art. 6 Abs. 1 Buchst. f DSGVO).</p>

    <h2>Wenn Sie an einer Sitzung teilnehmen</h2>
    <p>Wir speichern Ihre Antworten, Ihre Fragen und welche Fragen Sie unterstützen, jeweils mit einer Zufallskennung. Bei Antworten und Fragen kommt der Zeitpunkt dazu. Ihr Browser erzeugt die Kennung für jede Sitzung neu. Sie sorgt dafür, dass ein Neuladen nicht doppelt zählt. Ihre IP-Adresse speichern wir nicht zu Ihren Antworten.</p>
    <p>Wer einen falschen Code eingibt, dessen IP-Adresse bleibt höchstens etwa zwei Stunden im Arbeitsspeicher. So verhindern wir, dass Programme Codes durchprobieren. Rechtsgrundlage ist unser berechtigtes Interesse, Sitzungen vor Fremden zu schützen (Art. 6 Abs. 1 Buchst. f DSGVO).</p>
    <p>Manche Sitzungen sind nur für Eingeladene. Dann gibt uns die vortragende Person Ihre E-Mail-Adresse, und wir schicken Ihnen einen persönlichen Link{o.mail ? ' über unseren Mail-Dienstleister' : ''}. Die Zufallskennung entsteht aus diesem Link. Adressen und Antworten speichern wir getrennt und ohne Verbindung, den Link selbst speichern wir nicht. Endet die Sitzung, löschen wir die Adressen, es bleibt nur die Zahl der Eingeladenen. Nehmen nur sehr wenige Menschen teil, lässt sich eine Antwort trotzdem manchmal erraten.</p>
    <p>Freie Texte und Fragen können auf der Leinwand erscheinen. Schreiben Sie dort nichts Persönliches hinein, das der Saal nicht lesen soll. Die Ergebnisse sieht die vortragende Person, auch nach der Sitzung und als Export.</p>
    <p>Führt eine Firma, eine Schule oder eine andere Organisation die Sitzung durch, ist in der Regel sie für die Inhalte verantwortlich, und wir verarbeiten sie in ihrem Auftrag. Im Übrigen ist die Rechtsgrundlage unser berechtigtes Interesse, die von Ihnen gewünschte Teilnahme zu ermöglichen (Art. 6 Abs. 1 Buchst. f DSGVO).</p>

    <h2>Wenn Sie ein Konto haben</h2>
    <p>Für das Konto speichern wir Benutzername, E-Mail-Adresse und einen Prüfwert (Hash) Ihres Passworts, nie das Passwort selbst. Ohne diese Angaben können wir kein Konto anlegen. Dazu kommen Ihre Präsentationen, hochgeladene Bilder und die Ergebnisse Ihrer Sitzungen. Ein Bild kann jeder abrufen, der seine nicht erratbare Adresse kennt, denn auch das Publikum muss es sehen.</p>
    <p>Bei der Anmeldung verarbeitet unser Anmeldedienst Ihre IP-Adresse und den Zeitpunkt. Fehlgeschlagene Anmeldungen protokolliert er, um das Ausprobieren von Passwörtern zu erkennen.</p>
    <p>Rechtsgrundlage ist der Vertrag über die Nutzung von Plenarly (Art. 6 Abs. 1 Buchst. b DSGVO), für den Schutz der Anmeldung unser berechtigtes Interesse an der Sicherheit (Art. 6 Abs. 1 Buchst. f DSGVO).</p>

    {o.contactForm && <>
      <h2>Wenn Sie uns schreiben</h2>
      <p>Das Kontaktformular schickt uns Ihre E-Mail-Adresse und Ihre Nachricht als E-Mail. In Plenarly selbst speichern wir die Nachricht nicht. Wir nutzen sie, um Ihnen zu antworten, und löschen sie, wenn Ihr Anliegen erledigt ist und keine gesetzliche Pflicht zum Aufbewahren besteht.</p>
      <p>Gegen massenhaftes Versenden zählt Plenarly die Nachrichten je IP-Adresse. Die Adresse bleibt dafür höchstens etwa zwei Stunden im Arbeitsspeicher. Rechtsgrundlage ist unser berechtigtes Interesse, Anfragen zu beantworten und Missbrauch zu verhindern (Art. 6 Abs. 1 Buchst. f DSGVO). Geht es um einen Vertrag, ist es Art. 6 Abs. 1 Buchst. b DSGVO.</p>
    </>}

    <h2>Cookies und Browserspeicher</h2>
    <p>Alle Einträge sind für Funktionen nötig, die Sie selbst nutzen. Dafür ist keine Einwilligung erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG).</p>
    <div className="scroller"><table>
      <thead><tr><th>Eintrag</th><th>Wofür</th><th>Wie lange</th></tr></thead>
      <tbody>
        <tr><td>Kennung je Sitzung, bei Einladungen Ihr persönlicher Schlüssel</td><td>Ein Neuladen zählt nicht doppelt</td><td>Bis Sie die Browserdaten löschen</td></tr>
        <tr><td>Gewählte Sprache</td><td>Nur wenn Sie eine Sprache auswählen</td><td>Bis Sie zur Sprache Ihres Browsers zurückwechseln oder die Browserdaten löschen</td></tr>
        <tr><td>„Angemeldet“</td><td>Die Startseite zeigt den passenden Knopf</td><td>Bis Sie sich abmelden</td></tr>
        <tr><td>Letzte Seite</td><td>Nach erneuter Anmeldung geht es dort weiter</td><td>Bis zur Anmeldung oder bis der Tab geschlossen wird</td></tr>
        <tr><td>Anmelde-Cookies</td><td>Sie bleiben angemeldet, die Anmeldung ist geschützt</td><td>Bis zur Abmeldung, höchstens 7 Tage</td></tr>
        <tr><td>Cookies der Anmeldeseite</td><td>Sprache und, falls gewünscht, Ihr Benutzername</td><td>Bis zu einem Jahr</td></tr>
      </tbody>
    </table></div>

    <h2>Wer Daten erhält</h2>
    <p>Wir verkaufen keine Daten und geben sie nicht für Werbung weiter. Diese Dienstleister verarbeiten Daten in unserem Auftrag:</p>
    <ul>
      <li>Betrieb der Server: {o.hosting ?? 'unser Hosting-Anbieter'}</li>
      {o.mail && <li>Versand von E-Mails zum Konto{o.contactForm && ' und aus dem Kontaktformular'}: {o.mail}</li>}
    </ul>
    {o.mail && o.mailInUsa && <p>Für den Versand erhält der E-Mail-Dienst Ihre E-Mail-Adresse und den Inhalt der Nachricht, etwa den Link für ein neues Passwort. Er speichert diese Daten in den USA. Grundlage dafür ist der Angemessenheitsbeschluss der EU-Kommission zum EU-US-Datenschutzrahmen (Art. 45 DSGVO), nach dem der Anbieter zertifiziert ist. Zusätzlich gelten die Standardvertragsklauseln der EU (Art. 46 DSGVO). Eine Kopie senden wir Ihnen auf Anfrage. Wer nur an Sitzungen teilnimmt, ist davon nicht betroffen.</p>}

    <h2>Wie lange wir speichern</h2>
    <ul>
      <li>Präsentationen und Sitzungen bleiben, bis die vortragende Person sie löscht. Mit einer Sitzung verschwinden auch ihre Antworten, Fragen und Stimmen.</li>
      <li>Bilder löschen wir, wenn keine Präsentation und keine Sitzung sie mehr verwendet.</li>
      <li>Ihr Konto und alles, was dazugehört, löschen wir, wenn Sie uns darum bitten. Eine E-Mail genügt.</li>
      <li>In Sicherungskopien können gelöschte Daten noch enthalten sein, bis die Kopien überschrieben werden.</li>
    </ul>

    <h2>Ihre Rechte</h2>
    <p>Sie können Auskunft über Ihre Daten verlangen, sie berichtigen, löschen oder einschränken lassen und sie in einem gängigen Format erhalten (Art. 15 bis 20 DSGVO). Schreiben Sie uns dazu an <Mail of={o} />.</p>
    <p><strong>Widerspruch:</strong> Soweit wir Daten auf Grundlage eines berechtigten Interesses verarbeiten, können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).</p>
    <p>Haben Sie ohne Konto teilgenommen, können wir Ihre Antworten nur über die Kennung in Ihrem Browser finden. Nennen Sie uns dann bitte auch den Code der Sitzung.</p>
    <p>Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa an Ihrem Wohnort (Art. 77 DSGVO). Automatisierte Entscheidungen oder Profile gibt es bei uns nicht.</p>
  </>
);

const English = ({ of: o }: { of: Operator }) => (
  <>
    <h2>In short</h2>
    <ul>
      <li>People who take part in a session need no account and give neither a name nor an email address.</li>
      <li>There are no ads, no visitor statistics and nothing loaded from other companies' servers. The fonts are ours to serve, too.</li>
      <li>We use cookies and browser storage only for what would not work without them.</li>
    </ul>

    <h2>Who is responsible</h2>
    <Address of={o} />
    <p><Mail of={o} /></p>
    {o.dataProtectionOfficer && <p>Data protection officer: {o.dataProtectionOfficer}</p>}

    <h2>When you open the website</h2>
    <p>Your browser sends your IP address, the address you open, and details about browser and language. We need this to send you the page. {o.accessLog ? 'Our server logs these details with the time so that we can detect errors and attacks. The logs have a fixed maximum size, and the oldest entries are deleted automatically.' : 'We keep no access logs.'} The legal basis is our legitimate interest in providing the website securely (Art. 6(1)(f) GDPR).</p>

    <h2>When you take part in a session</h2>
    <p>We store your answers, your questions and which questions you support, each with a random identifier. Answers and questions also carry the time. Your browser makes up a new identifier for every session. It keeps a reload from counting twice. We do not store your IP address with your answers.</p>
    <p>If you enter a wrong code, your IP address stays in memory for about two hours at most. This keeps programs from trying out codes. The legal basis is our legitimate interest in protecting sessions from strangers (Art. 6(1)(f) GDPR).</p>
    <p>Some sessions are for invited people only. The presenter then gives us your email address, and we send you a personal link{o.mail ? ' through our mail provider' : ''}. The random identifier comes from this link. We store addresses and answers apart, with no connection between them, and we do not store the link itself. When the session ends we delete the addresses; only the number of invited people remains. If very few people take part, an answer can still sometimes be guessed.</p>
    <p>Free texts and questions can appear on the big screen. Do not write anything personal there that the room should not read. The presenter sees the results, also after the session and as an export.</p>
    <p>If a company, a school or another organisation holds the session, it is usually responsible for the content, and we process it on its behalf. Otherwise the legal basis is our legitimate interest in enabling the participation you asked for (Art. 6(1)(f) GDPR).</p>

    <h2>When you have an account</h2>
    <p>For the account we store your username, your email address and a hash of your password, never the password itself. Without these we cannot create an account. Your presentations, uploaded images and the results of your sessions are stored as well. Anyone who knows the unguessable address of an image can open it, because the audience has to see it too.</p>
    <p>When you log in, our login service processes your IP address and the time. It records failed logins to detect people trying out passwords.</p>
    <p>The legal basis is the contract about using Plenarly (Art. 6(1)(b) GDPR) and, for protecting the login, our legitimate interest in security (Art. 6(1)(f) GDPR).</p>

    {o.contactForm && <>
      <h2>When you write to us</h2>
      <p>The contact form sends us your email address and your message as an email. Plenarly itself does not store the message. We use it to reply to you and delete it once your request is settled, unless the law requires us to keep it.</p>
      <p>To prevent mass sending, Plenarly counts messages per IP address. For this the address stays in memory for about two hours at most. The legal basis is our legitimate interest in answering requests and preventing abuse (Art. 6(1)(f) GDPR). If it is about a contract, it is Art. 6(1)(b) GDPR.</p>
    </>}

    <h2>Cookies and browser storage</h2>
    <p>Every entry is necessary for something you use yourself. This needs no consent (section 25(2) no. 2 of the German TDDDG).</p>
    <div className="scroller"><table>
      <thead><tr><th>Entry</th><th>What for</th><th>How long</th></tr></thead>
      <tbody>
        <tr><td>Identifier per session, with invitations your personal key</td><td>A reload does not count twice</td><td>Until you clear the browser's data</td></tr>
        <tr><td>Chosen language</td><td>Only if you pick a language</td><td>Until you switch back to your browser's language or clear the browser's data</td></tr>
        <tr><td>“Logged in”</td><td>The home page shows the right button</td><td>Until you log out</td></tr>
        <tr><td>Last page</td><td>You continue there after logging in again</td><td>Until you log in or close the tab</td></tr>
        <tr><td>Login cookies</td><td>You stay logged in, and the login is protected</td><td>Until you log out, 7 days at most</td></tr>
        <tr><td>Cookies of the login page</td><td>Language and, if you wish, your username</td><td>Up to a year</td></tr>
      </tbody>
    </table></div>

    <h2>Who receives data</h2>
    <p>We do not sell data or pass it on for advertising. These service providers process data on our behalf:</p>
    <ul>
      <li>Running the servers: {o.hosting ?? 'our hosting provider'}</li>
      {o.mail && <li>Sending mails about the account{o.contactForm && ' and from the contact form'}: {o.mail}</li>}
    </ul>
    {o.mail && o.mailInUsa && <p>To send a mail, the mail service receives your email address and the content of the message, such as the link for choosing a new password. It stores this data in the USA. The basis is the European Commission's adequacy decision on the EU-U.S. Data Privacy Framework (Art. 45 GDPR), under which the provider is certified. The EU's standard contractual clauses apply as well (Art. 46 GDPR). We send you a copy on request. People who only take part in sessions are not affected.</p>}

    <h2>How long we store data</h2>
    <ul>
      <li>Presentations and sessions stay until the presenter deletes them. Deleting a session also deletes its answers, questions and votes.</li>
      <li>We delete images once no presentation and no session uses them any more.</li>
      <li>We delete your account and everything that belongs to it when you ask us to. An email is enough.</li>
      <li>Backups can still contain deleted data until they are overwritten.</li>
    </ul>

    <h2>Your rights</h2>
    <p>You can ask for access to your data, have it corrected, deleted or restricted, and receive it in a common format (Art. 15 to 20 GDPR). Write to <Mail of={o} />.</p>
    <p><strong>Objection:</strong> Where we process data on the basis of a legitimate interest, you can object at any time on grounds relating to your particular situation (Art. 21 GDPR).</p>
    <p>If you took part without an account, we can only find your answers through the identifier in your browser. Please also tell us the code of the session.</p>
    <p>You can also complain to a data protection authority, for example where you live (Art. 77 GDPR). We make no automated decisions and build no profiles.</p>
  </>
);
