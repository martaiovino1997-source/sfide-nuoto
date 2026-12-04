import { useState, type FormEvent } from 'react';
import { formatTime, parseTime } from '../lib/time';
import type { FeedRow } from '../lib/types';

export default function TimeForm({
  c,
  onSave,
  onCancel,
}: {
  c: FeedRow;
  onSave: (t1: number, t2: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [t1, setT1] = useState(c.p1_time_cs ? formatTime(c.p1_time_cs) : '');
  const [t2, setT2] = useState(c.p2_time_cs ? formatTime(c.p2_time_cs) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const a = parseTime(t1);
    const b = parseTime(t2);
    if (a == null || b == null) return setError('Tempo non valido');
    setBusy(true);
    setError('');
    try {
      await onSave(a, b);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit} style={{ maxWidth: 'none' }}>
      <p className="note">Scrivi i tempi così: 31,45 oppure 1:02,30</p>
      <label className="field">
        <span>Tempo di {c.p1_nickname}</span>
        <input inputMode="decimal" value={t1} onChange={(e) => setT1(e.target.value)} placeholder="31,45" />
      </label>
      <label className="field">
        <span>Tempo di {c.p2_nickname}</span>
        <input inputMode="decimal" value={t2} onChange={(e) => setT2(e.target.value)} placeholder="32,10" />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Annulla
        </button>
        <button className="btn primary" disabled={busy}>
          Salva tempi
        </button>
      </div>
    </form>
  );
}
