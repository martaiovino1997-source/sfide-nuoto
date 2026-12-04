import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Avatar({ path, name, size = 56 }: { path: string | null; name: string; size?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (path) api.photoUrl(path).then((u) => alive && setUrl(u), () => {});
    return () => {
      alive = false;
    };
  }, [path]);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  return url ? (
    <img className="avatar" src={url} alt={name} style={style} />
  ) : (
    <span className="avatar avatar-empty" style={style} aria-label={name}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
