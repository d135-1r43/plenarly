import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { useLanguage } from '../i18n';

export function ContactForm() {
  const { t: { contact: t } } = useLanguage();
  const [message, setMessage] = useState({ email: '', text: '', website: '' });
  const [state, setState] = useState<'open' | 'sending' | 'sent' | 'many' | 'failed'>('open');
  const set = (patch: Partial<typeof message>) => setMessage((m) => ({ ...m, ...patch }));

  async function send(e: FormEvent) {
    e.preventDefault();
    setState('sending');
    try {
      await api.contact(message);
      setState('sent');
    } catch (e) {
      setState(e instanceof ApiError && e.status === 429 ? 'many' : 'failed');
    }
  }

  if (state === 'sent') return <p className="received" role="status">{t.sent(message.email)}</p>;
  return (
    <form className="contactform" onSubmit={send}>
      <label className="field">{t.email}
        <input type="email" required maxLength={254} autoComplete="email" value={message.email} onChange={(e) => set({ email: e.target.value })} />
      </label>
      <label className="field">{t.text}
        <textarea required rows={6} maxLength={5000} value={message.text} onChange={(e) => set({ text: e.target.value })} />
      </label>
      {/* People never see this; programs that fill in everything give themselves away */}
      <label className="trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={message.website} onChange={(e) => set({ website: e.target.value })} /></label>
      {(state === 'many' || state === 'failed') && <p className="notice" role="alert">{t[state]}</p>}
      <button className="btn primary" disabled={state === 'sending'}>{state === 'sending' ? t.sending : t.submit}</button>
    </form>
  );
}
