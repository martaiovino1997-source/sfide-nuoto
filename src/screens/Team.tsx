import { useCallback, useEffect, useState } from 'react';
import { api, type Player } from '../lib/api';
import Avatar from '../components/Avatar';
import LevelBadge from '../components/LevelBadge';
import { ProfileForm } from './ProfileSetup';
import Admin from './Admin';
import { enablePush, pushState, type PushResult } from '../lib/push';

const PUSH_MSG: Record<PushResult, string> = {
  ok: 'Notifiche attive ✓',
  'needs-install': "Su iPhone prima aggiungi l'app alla schermata Home, poi aprila dall'icona e riprova.",
  denied: 'Hai bloccato le notifiche: riattivale dalle impostazioni del telefono.',
  unsupported: 'Questo telefono non supporta le notifiche.',
};

export default function Team({ me }: { me: string }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [editing, setEditing] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');
  const [push, setPush] = useState<string>(pushState() === 'on' ? PUSH_MSG.ok : '');

  const load = useCallback(() => api.listPlayers().then(setPlayers, (e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const mine = players.find((p) => p.id === me);
  if (admin) return <Admin onClose={() => { setAdmin(false); load(); }} />;

  return (
    <main className="screen">
      <h1>La squadra</h1>
      {error && <p className="error">{error}</p>}
      {editing && mine ? (
        <div className="card">
          <h2>Il mio profilo</h2>
          <ProfileForm
            initialNickname={mine.nickname}
            initialIcon={mine.photo_path}
            initialLevel={mine.level}
            requireIcon={false}
            submitLabel="Salva"
            onSubmit={async (nickname, icon, level) => {
              await api.updateProfile(nickname, icon ?? undefined, level ?? undefined);
              setEditing(false);
              await load();
            }}
          />
          <button className="btn link" onClick={() => setEditing(false)}>
            Annulla
          </button>
        </div>
      ) : (
        mine && (
          <button className="btn secondary" style={{ width: '100%' }} onClick={() => setEditing(true)}>
            Modifica il mio profilo
          </button>
        )
      )}
      {push === PUSH_MSG.ok ? (
        <p className="note">{push}</p>
      ) : (
        <>
          <button
            className="btn primary"
            style={{ width: '100%', marginTop: 10 }}
            onClick={async () => {
              try {
                setPush(PUSH_MSG[await enablePush()]);
              } catch {
                setPush('Attivazione non riuscita, riprova.');
              }
            }}
          >
            🔔 Avvisami quando c'è l'estrazione
          </button>
          {push && <p className="note">{push}</p>}
        </>
      )}
      <div className="grid">
        {players.map((p) => (
          <div key={p.id} className="member">
            <Avatar path={p.photo_path} name={p.nickname} size={80} />
            <span>{p.nickname}</span>
            <LevelBadge level={p.level} />
          </div>
        ))}
      </div>
      <button className="btn link" onClick={() => setAdmin(true)}>
        Area admin
      </button>
    </main>
  );
}
