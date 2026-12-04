import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';

export default function Join({ onJoined }: { onJoined: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (await api.joinTeam(code)) onJoined();
      else setError('Codice non valido');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen center">
      <div className="logo">🏊</div>
      <h1>Sfide Nuoto</h1>
      <p className="muted">Scrivi il codice della squadra che trovi nel gruppo.</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Codice squadra</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy || !code.trim()}>
          Entra
        </button>
      </form>
    </main>
  );
}
