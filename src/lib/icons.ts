/** Icone del profilo: animali che nuotano (i treni restano per i livelli). Nel database si salva "icon:<id>". */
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
] as const;

export type Icon = (typeof ICONS)[number];

export const iconPath = (icon: Icon) => `icon:${icon.id}`;
export const iconOf = (path: string | null | undefined) => ICONS.find((i) => path === iconPath(i));
