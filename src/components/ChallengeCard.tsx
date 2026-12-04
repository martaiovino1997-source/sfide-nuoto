import { useState } from 'react';
import Avatar from './Avatar';
import LevelBadge from './LevelBadge';
import TimeForm from './TimeForm';
import { outcome } from '../lib/challenge';
import { formatTime } from '../lib/time';
import type { FeedRow, SlotResponse } from '../lib/types';

function responseLabel(r: SlotResponse | null) {
  if (r === 'accepted') return <span className="state ok">✓ Accettato</span>;
  if (r === 'pending') return <span className="state wait">Deve rispondere</span>;
  return null;
}

export default function ChallengeCard({
  c,
  me,
  onRespond,
  onSaveTimes,
}: {
  c: FeedRow;
  me: string;
  onRespond: (accept: boolean) => Promise<void>;
  onSaveTimes: (t1: number, t2: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const res = outcome(c);
  const myResponse = c.p1_id === me ? c.p1_response : c.p2_id === me ? c.p2_response : null;

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const fighter = (n: 1 | 2) => {
    const nick = (n === 1 ? c.p1_nickname : c.p2_nickname) ?? '—';
    const photo = n === 1 ? c.p1_photo : c.p2_photo;
    const time = n === 1 ? c.p1_time_cs : c.p2_time_cs;
    const resp = n === 1 ? c.p1_response : c.p2_response;
    const winner = res?.kind === 'win' && res.winner === n;
    return (
      <div className={`fighter${winner ? ' winner' : ''}`}>
        <Avatar path={photo} name={nick} size={84} />
        <span>{nick}</span>
        <LevelBadge level={n === 1 ? c.p1_level : c.p2_level} />
        {c.status === 'completed' && time != null && <span className="time">{formatTime(time)}</span>}
        {c.status === 'pending' && responseLabel(resp)}
      </div>
    );
  };

  return (
    <section className="card">
      <div className="card-head">
        <div className="kicker">Sfida della settimana</div>
        <div className="race">50 stile libero</div>
      </div>
      <div className="versus">
        {fighter(1)}
        <div className="vs">VS</div>
        {fighter(2)}
      </div>

      {c.status === 'pending' && myResponse === 'pending' && !confirmDecline && (
        <div className="btn-row">
          <button className="btn danger" disabled={busy} onClick={() => setConfirmDecline(true)}>
            Rifiuto
          </button>
          <button className="btn primary" disabled={busy} onClick={() => act(() => onRespond(true))}>
            Accetto
          </button>
        </div>
      )}
      {confirmDecline && (
        <div className="stack" style={{ maxWidth: 'none' }}>
          <p className="banner">Sicuro? Verrà estratto un sostituto</p>
          <div className="btn-row">
            <button className="btn secondary" onClick={() => setConfirmDecline(false)}>
              Annulla
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => act(async () => {
                await onRespond(false);
                setConfirmDecline(false);
              })}
            >
              Sì, rifiuto
            </button>
          </div>
        </div>
      )}
      {c.status === 'pending' && myResponse !== 'pending' && <p className="banner">In attesa di conferma</p>}

      {c.status === 'confirmed' && !editing && (
        <>
          <p className="banner">Sfida confermata! 💪</p>
          <button className="btn primary" onClick={() => setEditing(true)}>
            Inserisci tempi
          </button>
        </>
      )}

      {c.status === 'completed' && !editing && (
        <>
          <p className="banner">{res?.kind === 'draw' ? 'Pareggio!' : `Vince ${res?.winner === 1 ? c.p1_nickname : c.p2_nickname}!`}</p>
          {c.entered_by_nickname && <p className="note">Tempi inseriti da {c.entered_by_nickname}</p>}
          <button className="btn link" onClick={() => setEditing(true)}>
            Correggi tempi
          </button>
        </>
      )}

      {c.status === 'skipped' && <p className="banner">Sfida saltata</p>}

      {editing && (
        <TimeForm
          c={c}
          onCancel={() => setEditing(false)}
          onSave={async (t1, t2) => {
            await onSaveTimes(t1, t2);
            setEditing(false);
          }}
        />
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
