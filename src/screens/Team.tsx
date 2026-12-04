import { useCallback, useEffect, useState } from 'react';
import { api, type Player } from '../lib/api';
import Avatar from '../components/Avatar';
import { ProfileForm } from './ProfileSetup';
import Admin from './Admin';

export default function Team({ me }: { me: string }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [editing, setEditing] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');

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
            requirePhoto={false}
            submitLabel="Salva"
            onSubmit={async (nickname, photo) => {
              await api.updateProfile(nickname, photo ?? undefined);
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
      <div className="grid">
        {players.map((p) => (
          <div key={p.id} className="member">
            <Avatar path={p.photo_path} name={p.nickname} size={80} />
            <span>{p.nickname}</span>
          </div>
        ))}
      </div>
      <button className="btn link" onClick={() => setAdmin(true)}>
        Area admin
      </button>
    </main>
  );
}
