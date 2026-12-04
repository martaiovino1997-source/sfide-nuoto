import { useState, type FormEvent } from 'react';
import { api, type Player } from '../lib/api';
import Avatar from '../components/Avatar';
import { LEVELS } from '../lib/levels';

export default function Admin({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('');
  const [ok, setOk] = useState(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [removing, setRemoving] = useState<Player | null>(null);
  const [newCode, setNewCode] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function run(fn: () => Promise<unknown>, success: string) {
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(success);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function login(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (await api.adminCheck(code)) {
      setOk(true);
      setPlayers(await api.listPlayers());
    } else setError('Codice admin non valido');
  }

  return (
    <main className="screen">
      <h1>Area admin</h1>
      {!ok ? (
        <form className="stack" onSubmit={login}>
          <label className="field">
            <span>Codice admin</span>
            <input type="password" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="btn primary" disabled={!code}>
            Entra
          </button>
        </form>
      ) : (
        <div className="admin">
          <section className="card">
            <h2>Estrazione</h2>
            <p className="note">Usalo solo se l'estrazione automatica di questa settimana non è partita.</p>
            <button className="btn primary" onClick={() => run(() => api.adminDrawNow(code), 'Estrazione fatta!')}>
              Estrai adesso
            </button>
          </section>
          <section className="card">
            <h2>Togli dalla squadra</h2>
            <p className="note">I suoi risultati restano nell'archivio.</p>
            <div className="list">
              {players.map((p) =>
                removing?.id === p.id ? (
                  <div key={p.id} className="btn-row">
                    <button className="btn secondary" onClick={() => setRemoving(null)}>
                      Annulla
                    </button>
                    <button
                      className="btn danger"
                      onClick={() =>
                        run(async () => {
                          await api.adminRemovePlayer(code, p.id);
                          setRemoving(null);
                          setPlayers((ps) => ps.filter((x) => x.id !== p.id));
                        }, `${p.nickname} non è più in squadra`)
                      }
                    >
                      {`Sì, togli ${p.nickname}`}
                    </button>
                  </div>
                ) : (
                  <button key={p.id} className="row" aria-label={`Togli ${p.nickname}`} onClick={() => setRemoving(p)}>
                    <Avatar path={p.photo_path} name={p.nickname} size={36} />
                    <span className="grow">{p.nickname}</span>
                    <span>✕</span>
                  </button>
                ),
              )}
            </div>
          </section>
          <section className="card">
            <h2>Livelli</h2>
            <div className="list">
              {players.map((p) => (
                <label key={p.id} className="row">
                  <Avatar path={p.photo_path} name={p.nickname} size={36} />
                  <span className="grow">{p.nickname}</span>
                  <select
                    aria-label={`Livello di ${p.nickname}`}
                    value={p.level}
                    onChange={(e) => {
                      const level = Number(e.target.value);
                      run(async () => {
                        await api.adminSetLevel(code, p.id, level);
                        setPlayers((ps) => ps.map((x) => (x.id === p.id ? { ...x, level } : x)));
                      }, `Livello di ${p.nickname} aggiornato`);
                    }}
                  >
                    {LEVELS.map((l) => (
                      <option key={l.id} value={l.id}>{`${l.icon} ${l.name}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <section className="card">
            <h2>Codice squadra</h2>
            <label className="field">
              <span>Nuovo codice squadra</span>
              <input value={newCode} onChange={(e) => setNewCode(e.target.value)} autoCapitalize="characters" />
            </label>
            <button
              className="btn secondary"
              disabled={!newCode.trim()}
              onClick={() => run(() => api.adminSetTeamCode(code, newCode), 'Codice cambiato: mandalo nel gruppo!')}
            >
              Cambia codice
            </button>
          </section>
        </div>
      )}
      {msg && <p className="banner">{msg}</p>}
      {error && <p className="error">{error}</p>}
      <button className="btn link" onClick={onClose}>
        Torna alla squadra
      </button>
    </main>
  );
}
