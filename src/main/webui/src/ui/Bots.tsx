import type { FromPresenter, Send } from '../room';

/** Development only: fills the room with bots that answer every slide. The server has none in production. */
export function Bots({ send }: { send: Send<FromPresenter> }) {
  return (
    <details className="bots">
      <summary className="btn quiet">Bots</summary>
      <div>
        {[1, 10, 50].map((count) => <button key={count} type="button" className="btn" onClick={() => send({ t: 'bots', count })}>+ {count}</button>)}
        <button type="button" className="btn" onClick={() => send({ t: 'bots', count: 0 })}>Entfernen</button>
      </div>
    </details>
  );
}
