import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type BetRow, type FeedRow } from '../lib/api';

function result(b: BetRow) {
  if (b.status === 'won') return <span className="state ok">{`+${(b.payout ?? b.amount) - b.amount}`}</span>;
  if (b.status === 'lost') return <span className="state lost">perso</span>;
  if (b.status === 'void' || b.status === 'refunded') return <span className="state wait">rimborsato</span>;
  return null;
}

export default function BetPanel({ c, me }: { c: FeedRow; me: string }) {
  const [bets, setBets] = useState<BetRow[]>([]);
  const [coins, setCoins] = useState<number | null>(null);
  const [on, setOn] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [b, k] = await Promise.all([api.bets(c.id), api.myCoins()]);
      setBets(b);
      setCoins(k);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [c.id]);
  useEffect(() => {
    load();
  }, [load, c.status, c.p1_id, c.p2_id]);

  const nick = (id: string) => (id === c.p1_id ? c.p1_nickname : id === c.p2_id ? c.p2_nickname : '?');
  const live = bets.filter((b) => b.status !== 'refunded');
  const total = (id: string | null) => live.filter((b) => b.on_player_id === id).reduce((s, b) => s + b.amount, 0);
  const open = c.status === 'pending' || c.status === 'confirmed';
  const challenger = me === c.p1_id || me === c.p2_id;
  const alreadyBet = live.some((b) => b.bettor_id === me);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!on) return;
    setBusy(true);
    setError('');
    try {
      await api.placeBet(c.id, on, Number(amount));
      setAmount('');
      setOn(null);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card bets">
      <h2>Scommesse 🪙</h2>
      <div className="btn-row totals">
        {[c.p1_id, c.p2_id].map((id) => (
          <div key={id ?? 'x'} className="total">{`🪙 ${total(id)} su ${id ? nick(id) : '—'}`}</div>
        ))}
      </div>
      {live.length > 0 && (
        <ul className="bet-list">
          {bets.map((b) => (
            <li key={b.bettor_id + b.created_at}>
              <span>{`${b.bettor_nickname} 🪙 ${b.amount} su ${nick(b.on_player_id)}`}</span> {result(b)}
            </li>
          ))}
        </ul>
      )}
      {open && challenger && <p className="note">Gli sfidanti non puntano</p>}
      {open && !challenger && !alreadyBet && (
        <form className="stack" style={{ maxWidth: 'none' }} onSubmit={submit}>
          {coins != null && <p className="note">{`Hai 🪙 ${coins} bracciate`}</p>}
          <div className="btn-row" role="radiogroup" aria-label="Su chi punti">
            {[c.p1_id, c.p2_id].map(
              (id) =>
                id && (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={on === id}
                    className={`btn ${on === id ? 'primary' : 'secondary'}`}
                    onClick={() => setOn(id)}
                  >
                    {nick(id)}
                  </button>
                ),
            )}
          </div>
          <label className="field">
            <span>Bracciate</span>
            <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy || !on || !(Number(amount) >= 1)}>
            Punta
          </button>
        </form>
      )}
      {open && !challenger && alreadyBet && <p className="note">Hai già puntato: incrocia le dita! 🤞</p>}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
