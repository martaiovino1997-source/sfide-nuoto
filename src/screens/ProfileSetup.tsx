import { useEffect, useState, type FormEvent } from 'react';
import { api, type Player } from '../lib/api';
import { photoToCartoon } from '../lib/photo';
import { LEVELS } from '../lib/levels';
import LevelBadge from '../components/LevelBadge';
import Avatar from '../components/Avatar';

/** Photo picker + nickname form, shared by profile creation and profile editing. */
export function ProfileForm({
  initialNickname = '',
  requirePhoto,
  chooseLevel,
  submitLabel,
  onSubmit,
}: {
  initialNickname?: string;
  requirePhoto: boolean;
  chooseLevel: boolean;
  submitLabel: string;
  onSubmit: (nickname: string, photo: Blob | null, level: number | null) => Promise<void>;
}) {
  const [nickname, setNickname] = useState(initialNickname);
  const [level, setLevel] = useState<number | null>(null);
  const [making, setMaking] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    setMaking(true);
    try {
      const blob = await photoToCartoon(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setError('Non riesco a leggere questa foto, provane un\'altra');
    } finally {
      setMaking(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(nickname.trim(), photo, level);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const ready = nickname.trim().length >= 2 && (!requirePhoto || photo !== null) && (!chooseLevel || level !== null);
  return (
    <form onSubmit={submit} className="stack">
      <label className="photo-pick">
        {preview ? <img src={preview} alt="Anteprima foto" /> : <span>📷</span>}
        <span className="photo-pick-label">
          {making ? 'Trasformo in cartone…' : preview ? 'Cambia foto' : 'Scegli la tua foto'}
        </span>
        <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} hidden />
      </label>
      <label className="field">
        <span>Nickname</span>
        <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={20} autoComplete="off" />
      </label>
      {chooseLevel ? (
        <fieldset className="levels">
          <legend>Il tuo livello</legend>
          {LEVELS.map((l) => (
            <label key={l.id} className={`level-option${level === l.id ? ' selected' : ''}`}>
              <input type="radio" name="level" value={l.id} checked={level === l.id} onChange={() => setLevel(l.id)} />
              <span>{`${l.icon} ${l.name}`}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="note">Il livello lo cambia l'admin.</p>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={busy || making || !ready}>
        {submitLabel}
      </button>
    </form>
  );
}

export default function ProfileSetup({ onDone }: { onDone: () => void }) {
  const [claiming, setClaiming] = useState(false);
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (claiming && !players) api.listPlayers().then(setPlayers, (e) => setError(e.message));
  }, [claiming, players]);

  async function claim(id: string) {
    try {
      await api.claimPlayer(id);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (claiming) {
    return (
      <main className="screen">
        <h1>Chi sei?</h1>
        <p className="muted">Tocca il tuo profilo per usarlo su questo telefono.</p>
        {error && <p className="error">{error}</p>}
        <div className="list">
          {players?.map((p) => (
            <button key={p.id} className="row" onClick={() => claim(p.id)}>
              <Avatar path={p.photo_path} name={p.nickname} size={44} />
              <span className="grow">
                <span className="name">{p.nickname}</span>
                <br />
                <LevelBadge level={p.level} />
              </span>
            </button>
          ))}
        </div>
        <button className="btn link" onClick={() => setClaiming(false)}>
          Non ci sono: crea un profilo nuovo
        </button>
      </main>
    );
  }

  return (
    <main className="screen center">
      <h1>Crea il tuo profilo</h1>
      <p className="note privacy">
        🔒 Usa un soprannome, non il tuo nome e cognome. La foto diventa un cartone e la vede solo la squadra.
      </p>
      <ProfileForm
        requirePhoto
        chooseLevel
        submitLabel="Entra in squadra"
        onSubmit={async (nickname, photo, level) => {
          await api.createPlayer(nickname, photo!, level!);
          onDone();
        }}
      />
      <button className="btn link" onClick={() => setClaiming(true)}>
        Sono già in squadra
      </button>
    </main>
  );
}
