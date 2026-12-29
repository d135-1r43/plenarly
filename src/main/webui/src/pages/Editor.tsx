import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, blankSlide, canWeave, chartOf, complete, KINDS, signInAgain, randomId, type Kind, type Slide } from '../api';
import { useLanguage } from '../i18n';
import { Desk, Problem, useAttempt } from '../ui/Desk';
import { OpenSession } from '../ui/Invite';
import { ElectionForm } from '../ui/Election';
import { VoteForm } from '../ui/Ideas';
import { LiveBar, Locked, useLive } from '../ui/Live';
import { EMPTY, SlideView } from '../ui/SlideView';

interface Content { title: string; slides: Slide[] }
type Status = 'saved' | 'saving' | 'unsaved' | 'conflict';
const PAUSE_MS = 700;

/** Saves in the background, one request at a time, always with the version the last answer brought. */
function useDeck(id: string) {
  const [content, setContent] = useState<Content | null>(null);
  const [status, setStatus] = useState<Status>('saved');
  const [saved, setSaved] = useState(0);
  const [gone, setGone] = useState(false);
  const latest = useRef<Content | null>(null);
  const stored = useRef<Content | null>(null);
  const version = useRef(0);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stuck = useRef(false);

  /** True when everything is on the server. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    const save = async () => {
      try {
        while (latest.current && latest.current !== stored.current) {
          if (stuck.current) return false;
          const sent = latest.current;
          setStatus('saving');
          version.current = (await api.saveDeck(id, { ...sent, version: version.current })).version;
          stored.current = sent;
          setSaved(version.current);
        }
        setStatus('saved');
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.signedOut) signInAgain();
        stuck.current = e instanceof ApiError && e.status === 409;
        setStatus(stuck.current ? 'conflict' : 'unsaved');
        // Try again by itself: the connection may just have dropped
        if (!stuck.current) timer.current = setTimeout(flush, 5000);
        return false;
      }
    };
    // Cleared in a later step even if there was nothing to save; otherwise the finished promise would block every save after it
    running.current ??= save().finally(() => { running.current = null; });
    return running.current;
  }, [id]);

  const change = useCallback((edit: (c: Content) => Content) => {
    if (!latest.current) return;
    latest.current = edit(latest.current);
    setContent(latest.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, PAUSE_MS);
  }, [flush]);

  useEffect(() => {
    let current = true;
    api.deck(id).then((d) => {
      if (!current) return;
      version.current = d.version;
      latest.current = stored.current = { title: d.title, slides: d.slides };
      setContent(latest.current);
    }, (e) => {
      if (e instanceof ApiError && e.signedOut) signInAgain();
      else setGone(true);
    });
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current !== stored.current && !stuck.current) {
        flush();
        e.preventDefault();
      }
    };
    addEventListener('beforeunload', warn);
    return () => {
      current = false;
      removeEventListener('beforeunload', warn);
      flush().finally(() => clearTimeout(timer.current));
    };
  }, [id, flush]);

  return { content, status, saved, gone, change, flush };
}

export default function Editor() {
  const { id = '' } = useParams();
  const go = useNavigate();
  const { t: { editor: t, decks, kinds } } = useLanguage();
  const { content, status, saved, gone, change, flush } = useDeck(id);
  const { problem, attempt } = useAttempt();
  const [chosen, setChosen] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ slide: Slide; at: number } | null>(null);
  const [opening, setOpening] = useState(false);
  const live = useLive(Number(id), saved);

  if (gone) return <Desk><div className="page blankslate"><h1>{t.gone}</h1><Link className="btn" to="/decks">{t.back}</Link></div></Desk>;
  if (!content) return <Desk>{null}</Desk>;

  const { slides } = content;
  const at = Math.max(0, slides.findIndex((s) => s.id === chosen));
  const slide = slides[at] as Slide | undefined;
  const past = slide && live.locked(slide.id);
  const unfinished = slides.filter((s) => !complete(s)).length;

  const setSlides = (edit: (s: Slide[]) => Slide[]) => change((c) => ({ ...c, slides: edit(c.slides) }));
  const update = (patch: Partial<Slide>) => setSlides((all) => all.map((s) => (s.id === slide!.id ? { ...s, ...patch } : s)));
  const insert = (s: Slide, index: number) => {
    setSlides((all) => all.toSpliced(index, 0, s));
    setChosen(s.id);
  };
  const add = (kind: Kind) => insert(blankSlide(kind), slides.length ? at + 1 : 0);
  const move = (by: number) => {
    setChosen(slide!.id);
    setSlides((all) => all.toSpliced(at, 1).toSpliced(at + by, 0, slide!));
  };
  const remove = () => {
    setRemoved({ slide: slide!, at });
    setChosen((slides[at + 1] ?? slides[at - 1])?.id ?? null);
    setSlides((all) => all.toSpliced(at, 1));
  };
  const present = () => attempt(decks.failed.open, async () => { if (await flush()) setOpening(true); });

  return (
    <Desk bar={(
      <div className="deckbar">
        <input className="decktitle" aria-label={t.title} placeholder={decks.untitled} maxLength={100} value={content.title} onChange={(e) => change((c) => ({ ...c, title: e.target.value }))} />
        <span className="savestate" role="status">{status === 'saved' ? t.saved : status === 'saving' ? t.saving : t.unsaved}</span>
        {unfinished > 0 && <span className="tag">{t.unfinished(unfinished)}</span>}
        <button type="button" className="btn primary" disabled={!slides.length || unfinished > 0 || status === 'conflict'} title={unfinished ? decks.finishFirst : undefined} onClick={present}>{decks.present}</button>
      </div>
    )}>
      {opening && <OpenSession onClose={() => setOpening(false)} onOpen={async (emails) => { if (await flush()) go(`/present/${(await api.open(Number(id), emails)).id}`); }} />}
      <div className="editor">
        <nav className="rail" aria-label={t.slides}>
          <ol>
            {slides.map((s, i) => (
              <li key={s.id}>
                <button type="button" className="thumb" aria-current={i === at} aria-label={`${i + 1}: ${s.title || kinds[s.kind].name}`} onClick={() => setChosen(s.id)}>
                  <span className="number">{i + 1}</span>
                  <span className="screen" aria-hidden="true"><span className="screen-inner"><SlideView slide={s} results={EMPTY} /></span></span>
                  {!complete(s) && <span className="tag">{t.missing}</span>}
                </button>
              </li>
            ))}
          </ol>
          <details className="add" open={!slides.length || undefined}>
            <summary className="btn">{t.add}</summary>
            <div>
              {KINDS.map((k) => (
                <button key={k} type="button" onClick={(e) => { e.currentTarget.closest('details')!.open = false; add(k); }}><strong>{kinds[k].name}</strong><span>{kinds[k].about}</span></button>
              ))}
            </div>
          </details>
        </nav>

        <div className="canvas">
          {status === 'conflict' && <p className="notice" role="alert">{t.conflict} <button type="button" className="btn" onClick={() => location.reload()}>{t.reload}</button></p>}
          <LiveBar live={live} ready={slides.length > 0 && !unfinished && status !== 'conflict'} flush={flush} />
          <Problem>{problem}</Problem>
          {removed && (
            <p className="undo" role="status">{t.removed} <button type="button" className="btn" onClick={() => { insert(removed.slide, removed.at); setRemoved(null); }}>{t.undo}</button></p>
          )}
          {slide
            ? <section className="screen" aria-label={t.preview}><div className="screen-inner"><SlideView slide={slide} results={EMPTY} /></div></section>
            : <p className="blankslate">{t.empty}</p>}
        </div>

        {slide && (
          <section className="settings" aria-label={t.settings} key={slide.id}>
            <h2>{kinds[slide.kind].name}</h2>
            <div className="slideactions">
              <button type="button" className="btn" disabled={at === 0} onClick={() => move(-1)}>{t.up}</button>
              <button type="button" className="btn" disabled={at === slides.length - 1} onClick={() => move(1)}>{t.down}</button>
              <button type="button" className="btn" onClick={() => insert({ ...slide, id: randomId() }, at + 1)}>{t.duplicate}</button>
              <button type="button" className="btn" disabled={!!past} onClick={remove}>{t.remove}</button>
            </div>
            {past && <Locked past={past} onRelease={() => live.release([slide.id])} />}
            {past?.votable && <VoteForm slide={slide} update={update} />}
            <fieldset className="form" disabled={!!past}><Form slide={slide} update={update} voteAbove={!!past?.votable} /></fieldset>
          </section>
        )}
      </div>
    </Desk>
  );
}

function Form({ slide, update, voteAbove }: { slide: Slide; update: (patch: Partial<Slide>) => void; voteAbove: boolean }) {
  const { t: { editor: t, slide: names, election, ideas } } = useLanguage();
  const asks = slide.kind !== 'CONTENT';
  const list = slide.kind === 'CHOICE' || slide.kind === 'SCALE';
  const least = slide.kind === 'CHOICE' ? 2 : 1;
  const inputs = useRef<HTMLOListElement>(null);
  const setOption = (i: number, text: string) => update({ options: slide.options.with(i, text) });
  const addOption = () => {
    update({ options: [...slide.options, ''] });
    requestAnimationFrame(() => inputs.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus());
  };
  return (
    <>
      <label className="field">{asks ? t.question : t.heading}
        <textarea rows={2} maxLength={160} value={slide.title} onChange={(e) => update({ title: e.target.value.replace(/\n/g, ' ') })} />
      </label>
      <label className="field">{asks ? t.more : t.text}
        <textarea rows={asks ? 2 : 5} maxLength={1000} value={slide.text ?? ''} onChange={(e) => update({ text: e.target.value || null })} />
      </label>
      {list && (
        <fieldset className="field">
          <legend>{slide.kind === 'CHOICE' ? t.options : t.statements}</legend>
          <ol ref={inputs} className="options">
            {slide.options.map((option, i) => (
              <li key={i}>
                <input aria-label={names.option(i + 1)} maxLength={100} value={option} onChange={(e) => setOption(i, e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && slide.options.length < 8) addOption(); }} />
                <button type="button" className="btn icon" disabled={slide.options.length <= least} aria-label={t.removeOption(i + 1)} title={t.removeOption(i + 1)} onClick={() => update({ options: slide.options.toSpliced(i, 1) })}>
                  <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>
                </button>
              </li>
            ))}
          </ol>
          {slide.options.length < 8 && <button type="button" className="btn" onClick={addOption}>{slide.kind === 'CHOICE' ? t.addOption : t.addStatement}</button>}
        </fieldset>
      )}
      {(slide.kind === 'OPEN' || slide.kind === 'IDEAS') && !voteAbove && <VoteForm slide={slide} update={update} />}
      {slide.kind === 'ELECTION' && <ElectionForm slide={slide} update={update} />}
      {slide.kind === 'SCALE' && (
        <div className="two">
          <label className="field">{t.low}<input maxLength={40} value={slide.low ?? ''} onChange={(e) => update({ low: e.target.value || null })} /></label>
          <label className="field">{t.high}<input maxLength={40} value={slide.high ?? ''} onChange={(e) => update({ high: e.target.value || null })} /></label>
        </div>
      )}
      {slide.kind === 'CHOICE' && <label className="check"><input type="checkbox" checked={slide.multiple} onChange={(e) => update({ multiple: e.target.checked })} />{t.multiple}</label>}
      {slide.kind === 'CHOICE' && (
        <fieldset className="field">
          <legend>{t.chart}</legend>
          <div className="charts">
            <label><input type="radio" name="chart" checked={chartOf(slide) === 'BARS'} onChange={() => update({ chart: 'BARS' })} />
              <svg viewBox="0 0 32 18" aria-hidden="true"><path d="M1 3h26M1 9h13M1 15h19" strokeWidth="4" /></svg>{t.bars}</label>
            <label><input type="radio" name="chart" checked={chartOf(slide) === 'FAN'} disabled={slide.multiple} onChange={() => update({ chart: 'FAN' })} />
              <svg viewBox="0 0 32 18" aria-hidden="true"><path d="M4.5 17A11.500 11.500 0 0 1 11.200 6.500M13.200 5.800A11.500 11.500 0 0 1 24.800 9.600M26 11.300A11.500 11.500 0 0 1 27.500 17" strokeWidth="6" /></svg>{t.fan}</label>
            <label><input type="radio" name="chart" checked={chartOf(slide) === 'DOTS'} disabled={slide.multiple} onChange={() => update({ chart: 'DOTS' })} />
              <svg viewBox="0 0 32 18" aria-hidden="true"><path d="M5 15.500h0M8.200 7.700h0M16 4.500h0M23.800 7.700h0M27 15.500h0M11 15.500h0M16 10.900h0M21 15.500h0" strokeWidth="4.4" strokeLinecap="round" /></svg>{t.dots}</label>
          </div>
          {slide.multiple && <p className="hint">{t.fanNeedsOne}</p>}
        </fieldset>
      )}
      {slide.kind === 'SCALE' && (
        <fieldset className="field">
          <legend>{t.chart}</legend>
          <div className="charts">
            <label><input type="radio" name="chart" checked={chartOf(slide) === 'BARS'} onChange={() => update({ chart: 'BARS' })} />
              <svg viewBox="0 0 32 18" aria-hidden="true"><path d="M1 16.500C8 16.500 8 3 13 3S18 16.500 25 16.500M9 16.500C16 16.500 17 8 21 8S25 16.500 31 16.500" strokeWidth="2" strokeLinecap="round" /></svg>{t.curves}</label>
            <label><input type="radio" name="chart" checked={chartOf(slide) === 'WEB'} disabled={!canWeave(slide)} onChange={() => update({ chart: 'WEB' })} />
              <svg viewBox="0 0 32 18" aria-hidden="true"><path d="M16 1L24.600 7.200L21.300 17H10.700L7.400 7.200ZM16 10V1M16 10L24.600 7.200M16 10L21.300 17M16 10L10.700 17M16 10L7.400 7.200" strokeWidth=".8" strokeLinejoin="round" /><path d="M16 3.500L20.500 8.500L19.500 14.600L13.200 13.900L9.500 7.900Z" strokeWidth="2" strokeLinejoin="round" /></svg>{t.web}</label>
          </div>
          {!canWeave(slide) && <p className="hint">{t.webNeedsThree}</p>}
        </fieldset>
      )}
      {asks && <label className="check"><input type="checkbox" checked={slide.hideResults} onChange={(e) => update({ hideResults: e.target.checked })} /><span>{t.hideResults}{slide.kind === 'ELECTION' && <small>{election.hideText}</small>}{slide.kind === 'IDEAS' && <small>{ideas.hideText}</small>}</span></label>}
      <Picture slide={slide} update={update} />
    </>
  );
}

function Picture({ slide, update }: { slide: Slide; update: (patch: Partial<Slide>) => void }) {
  const { t: { editor: t } } = useLanguage();
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setState(t.tooBig);
    setState('busy');
    try {
      const { id } = await api.upload(file);
      update({ image: id });
      setState('idle');
    } catch (e) {
      if (e instanceof ApiError && e.signedOut) signInAgain();
      setState(e instanceof ApiError && e.status === 415 ? t.wrongType : t.uploadFailed);
    }
  }
  return (
    <div className="field">
      <span>{t.image}</span>
      <div className="slideactions">
        <label className="btn file">{state === 'busy' ? t.uploading : t.addImage}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={state === 'busy'} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {slide.image && <button type="button" className="btn" onClick={() => update({ image: null })}>{t.removeImage}</button>}
      </div>
      {state !== 'idle' && state !== 'busy' && <p className="notice" role="alert">{state}</p>}
    </div>
  );
}
