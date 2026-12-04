import { useEffect, useState } from 'react';
import { api, type CoinsRow, type FastestRow, type PointsRow } from '../lib/api';
import { formatTime } from '../lib/time';
import Avatar from '../components/Avatar';
import LevelBadge from '../components/LevelBadge';

const MEDALS = ['🥇', '🥈', '🥉'];
const Pos = ({ rank }: { rank: number | null }) =>
  rank != null && rank <= 3 ? <span className="medal">{MEDALS[rank - 1]}</span> : <span className="pos">{rank ?? ''}</span>;

export default function Standings({ me }: { me: string }) {
  const [tab, setTab] = useState<'points' | 'fastest' | 'coins'>('points');
  const [coins, setCoins] = useState<CoinsRow[]>([]);
  const [points, setPoints] = useState<PointsRow[]>([]);
  const [fastest, setFastest] = useState<FastestRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.standingsPoints(), api.standingsFastest(), api.standingsCoins()]).then(
      ([p, f, k]) => {
        setPoints(p);
        setFastest(f);
        setCoins(k);
      },
      (e) => setError(e.message),
    );
  }, []);

  return (
    <main className="screen">
      <h1>Classifiche</h1>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'points'} onClick={() => setTab('points')}>
          Re delle sfide
        </button>
        <button role="tab" aria-selected={tab === 'fastest'} onClick={() => setTab('fastest')}>
          Più veloci
        </button>
        <button role="tab" aria-selected={tab === 'coins'} onClick={() => setTab('coins')}>
          Re delle scommesse
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {tab === 'points' && (
        <ul className="list" style={{ listStyle: 'none', padding: 0 }}>
          {points.map((r) => (
            <li key={r.player_id} className={`row${r.player_id === me ? ' me' : ''}`}>
              <Pos rank={r.rank} />
              <Avatar path={r.photo_path} name={r.nickname} size={44} />
              <div className="grow">
                <div className="name">{r.nickname}</div>
                <div className="sub">
                  <LevelBadge level={r.level} /> · <span>{`${r.wins}V · ${r.draws}P · ${r.losses}S`}</span>
                </div>
              </div>
              <span className="value">{`${r.points} pt`}</span>
            </li>
          ))}
        </ul>
      )}
      {tab === 'fastest' && (
        <>
          <p className="note">Miglior tempo nelle sfide sui 50 stile libero</p>
          <ul className="list" style={{ listStyle: 'none', padding: 0 }}>
            {fastest.map((r) => (
              <li key={r.player_id} className={`row${r.player_id === me ? ' me' : ''}`}>
                <Pos rank={r.rank} />
                <Avatar path={r.photo_path} name={r.nickname} size={44} />
                <div className="grow">
                  <div className="name">{r.nickname}</div>
                </div>
                <span className="value">{r.best_cs != null ? formatTime(r.best_cs) : '—'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === 'coins' && (
        <>
          <p className="note">Bracciate 🪙 vinte con le scommesse (solo per gioco!)</p>
          <ul className="list" style={{ listStyle: 'none', padding: 0 }}>
            {coins.map((r) => (
              <li key={r.player_id} className={`row${r.player_id === me ? ' me' : ''}`}>
                <Pos rank={r.rank} />
                <Avatar path={r.photo_path} name={r.nickname} size={44} />
                <div className="grow">
                  <div className="name">{r.nickname}</div>
                  <div className="sub"><LevelBadge level={r.level} /></div>
                </div>
                <span className="value">{`🪙 ${r.coins}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
