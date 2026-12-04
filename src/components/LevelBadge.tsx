import { levelLabel } from '../lib/levels';

export default function LevelBadge({ level }: { level: number | null | undefined }) {
  return <span className="level">{levelLabel(level)}</span>;
}
