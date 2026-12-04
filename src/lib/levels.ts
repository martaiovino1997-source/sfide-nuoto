export const LEVELS = [
  { id: 0, name: '104', icon: '🚃' },
  { id: 1, name: 'Regionale', icon: '🚆' },
  { id: 2, name: 'Intercity', icon: '🚄' },
  { id: 3, name: 'Freccia Rossa', icon: '🚅' },
] as const;

export function levelLabel(level: number | null | undefined): string {
  const l = LEVELS[level ?? 1] ?? LEVELS[1];
  return `${l.icon} ${l.name}`;
}
