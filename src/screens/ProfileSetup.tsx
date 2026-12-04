import { useEffect, useState, type FormEvent } from 'react';
import { api, type Player } from '../lib/api';
import { cropToSquareJpeg } from '../lib/photo';
import Avatar from '../components/Avatar';

/** Photo picker + nickname form, shared by profile creation and profile editing. */
export function ProfileForm({
  initialNickname = '',
  requirePhoto,
  submitLabel,
  onSubmit,
}: {
  initialNickname?: string;
  requirePhoto: boolean;
  submitLabel: string;
  onSubmit: (nickname: string, photo: Blob | null) => Promise<void>;
}) {
  const [nickname, setNickname] = useState(initialNickname);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const blob = await cropToSquareJpeg(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setError('Non riesco a leggere questa foto, provane un\'altra');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(nickname.trim(), photo);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const ready = nickname.trim().length >= 2 && (!requirePhoto || photo !== null);
  return (
    <form onSubmit={submit} className="stack">
      <label className="photo-pick">
        {preview ? <img src={preview} alt="Anteprima foto" /> : <span>📷</span>}
        <span className="photo-pick-label">{preview ? 'Cambia foto' : 'Scegli la tua foto'}</span>
        <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} hidden />
      </label>
      <label className="field">
        <span>Nickname</span>
        <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={20} autoComplete="off" />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn primary" disabled={busy || !ready}>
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
              <span>{p.nickname}</span>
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
      <ProfileForm
        requirePhoto
        submitLabel="Entra in squadra"
        onSubmit={async (nickname, photo) => {
          await api.createPlayer(nickname, photo!);
          onDone();
        }}
      />
      <button className="btn link" onClick={() => setClaiming(true)}>
        Sono già in squadra
      </button>
    </main>
  );
}
