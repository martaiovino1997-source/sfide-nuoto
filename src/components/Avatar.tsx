import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { iconOf } from '../lib/icons';

export default function Avatar({ path, name, size = 56 }: { path: string | null; name: string; size?: number }) {
  const icon = iconOf(path);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // Le vecchie foto restano visibili finché la persona non sceglie un'icona.
    if (path && !icon) api.photoUrl(path).then((u) => alive && setUrl(u), () => {});
    return () => {
      alive = false;
    };
  }, [path, icon]);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (icon)
    return (
      <span className="avatar avatar-icon" style={{ ...style, fontSize: size * 0.55 }} role="img" aria-label={name}>
        {icon.emoji}
        <span className="avatar-extra" aria-hidden="true">{icon.extra}</span>
      </span>
    );
  return url ? (
    <img className="avatar" src={url} alt={name} style={style} />
  ) : (
    <span className="avatar avatar-empty" style={style} aria-label={name}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
