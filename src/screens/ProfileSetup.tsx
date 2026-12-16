import { useEffect, useState, type FormEvent } from 'react';
import { api, type Player } from '../lib/api';
import { ICONS, iconOf, iconPath } from '../lib/icons';
import { LEVELS } from '../lib/levels';
import LevelBadge from '../components/LevelBadge';
import Avatar from '../components/Avatar';

/** Icon picker + nickname form, shared by profile creation and profile editing. */
export function ProfileForm({
  initialNickname = '',
  initialIcon = null,
  requireIcon,
  chooseLevel,
  submitLabel,
  onSubmit,
}: {
  initialNickname?: string;
  initialIcon?: string | null;
  requireIcon: boolean;
  chooseLevel: boolean;
  submitLabel: string;
  onSubmit: (nickname: string, icon: string | null, level: number | null) => Promise<void>;
}) {
  const [nickname, setNickname] = useState(initialNickname);
  const [level, setLevel] = useState<number | null>(null);
  const [icon, setIcon] = useState<string | null>(iconOf(initialIcon) ? initialIcon : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(nickname.trim(), icon, level);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const ready = nickname.trim().length >= 2 && (!requireIcon || icon !== null) && (!chooseLevel || level !== null);
  return (
    <form onSubmit={submit} className="stack">
      <fieldset className="icons">
        <legend>Scegli la tua icona</legend>
        {ICONS.map((i) => (
          <label key={i.id} className={`icon-option${icon === iconPath(i) ? ' selected' : ''}`} title={i.label}>
            <input
              type="radio"
              name="icon"
              aria-label={i.label}
              checked={icon === iconPath(i)}
              onChange={() => setIcon(iconPath(i))}
            />
            <span aria-hidden="true">{i.emoji}</span>
            <span className="avatar-extra" aria-hidden="true">{i.extra}</span>
          </label>
        ))}
      </fieldset>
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
        🔒 Usa un soprannome, non il tuo nome e cognome. Al posto della foto scegli un'icona: niente facce nell'app.
      </p>
      <ProfileForm
        requireIcon
        chooseLevel
        submitLabel="Entra in squadra"
        onSubmit={async (nickname, icon, level) => {
          await api.createPlayer(nickname, icon!, level!);
          onDone();
        }}
      />
      <button className="btn link" onClick={() => setClaiming(true)}>
        Sono già in squadra
      </button>
    </main>
  );
}
