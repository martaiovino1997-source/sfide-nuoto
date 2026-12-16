/** Icone del profilo: animali che nuotano e trenini in costume. Nel database si salva "icon:<id>". */
export const ICONS = [
  { id: 'delfino', emoji: '🐬', extra: '🥽', label: 'Delfino' },
  { id: 'squalo', emoji: '🦈', extra: '🥽', label: 'Squalo' },
  { id: 'balena', emoji: '🐳', extra: '🧢', label: 'Balena' },
  { id: 'polpo', emoji: '🐙', extra: '🥽', label: 'Polpo' },
  { id: 'tartaruga', emoji: '🐢', extra: '🛟', label: 'Tartaruga' },
  { id: 'foca', emoji: '🦭', extra: '🧢', label: 'Foca' },
  { id: 'pinguino', emoji: '🐧', extra: '🥽', label: 'Pinguino' },
  { id: 'papera', emoji: '🦆', extra: '🛟', label: 'Papera' },
  { id: 'rana', emoji: '🐸', extra: '🥽', label: 'Rana' },
  { id: 'coccodrillo', emoji: '🐊', extra: '🧢', label: 'Coccodrillo' },
  { id: 'lontra', emoji: '🦦', extra: '🛟', label: 'Lontra' },
  { id: 'pesce', emoji: '🐠', extra: '🥽', label: 'Pesce' },
  { id: 'treno-104', emoji: '🚃', extra: '🛟', label: 'Trenino 104' },
  { id: 'treno-regionale', emoji: '🚆', extra: '🥽', label: 'Trenino Regionale' },
  { id: 'treno-intercity', emoji: '🚄', extra: '🛟', label: 'Trenino Intercity' },
  { id: 'treno-frecciarossa', emoji: '🚅', extra: '🥽', label: 'Trenino Freccia Rossa' },
] as const;

export type Icon = (typeof ICONS)[number];

export const iconPath = (icon: Icon) => `icon:${icon.id}`;
export const iconOf = (path: string | null | undefined) => ICONS.find((i) => path === iconPath(i));
