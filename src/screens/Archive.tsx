import { useEffect, useState } from 'react';
import { api, type FeedRow } from '../lib/api';
import { outcome } from '../lib/challenge';
import { formatTime } from '../lib/time';

const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export function weekLabel(weekStart: string) {
  const [, m, d] = weekStart.split('-').map(Number);
  return `Settimana del ${d} ${MONTHS[m - 1]}`;
}

function result(c: FeedRow) {
  if (c.status === 'skipped') return 'Saltata';
  if (c.status === 'pending') return 'In attesa di conferma';
  if (c.status === 'confirmed') return 'Da disputare';
  return `${formatTime(c.p1_time_cs!)} – ${formatTime(c.p2_time_cs!)}`;
}

export default function Archive() {
  const [rows, setRows] = useState<FeedRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.feed().then(setRows, (e) => setError(e.message));
  }, []);

  return (
    <main className="screen">
      <h1>Archivio</h1>
      {error && <p className="error">{error}</p>}
      {rows?.length === 0 && <p className="empty">Ancora nessuna sfida.</p>}
      <div className="list">
        {rows?.map((c) => {
          const o = outcome(c);
          const name = (n: 1 | 2) => {
            const nick = (n === 1 ? c.p1_nickname : c.p2_nickname) ?? '—';
            return o?.kind === 'win' && o.winner === n ? <b>🏆 {nick}</b> : nick;
          };
          return (
            <div key={c.id} className="row">
              <div className="grow">
                <div className="sub">{weekLabel(c.week_start)}</div>
                <div className="name">
                  {name(1)} vs {name(2)}
                </div>
              </div>
              <span className="value">{result(c)}</span>
            </div>
          );
        })}
      </div>
    </main>
  );
}
