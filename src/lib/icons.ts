/** Icone del profilo: animali che nuotano (i treni restano per i livelli). Nel database si salva "icon:<id>". */
export const ICONS = [
  { id: 'delfino', emoji: '🐬', label: 'Delfino' },
  { id: 'squalo', emoji: '🦈', label: 'Squalo' },
  { id: 'balena', emoji: '🐳', label: 'Balena' },
  { id: 'polpo', emoji: '🐙', label: 'Polpo' },
  { id: 'tartaruga', emoji: '🐢', label: 'Tartaruga' },
  { id: 'foca', emoji: '🦭', label: 'Foca' },
  { id: 'pinguino', emoji: '🐧', label: 'Pinguino' },
  { id: 'papera', emoji: '🦆', label: 'Papera' },
  { id: 'rana', emoji: '🐸', label: 'Rana' },
  { id: 'coccodrillo', emoji: '🐊', label: 'Coccodrillo' },
  { id: 'lontra', emoji: '🦦', label: 'Lontra' },
  { id: 'pesce', emoji: '🐠', label: 'Pesce tropicale' },
  { id: 'pesciolino', emoji: '🐟', label: 'Pesce' },
  { id: 'pesce-palla', emoji: '🐡', label: 'Pesce palla' },
  { id: 'balenottera', emoji: '🐋', label: 'Balenottera' },
  { id: 'calamaro', emoji: '🦑', label: 'Calamaro' },
  { id: 'granchio', emoji: '🦀', label: 'Granchio' },
  { id: 'aragosta', emoji: '🦞', label: 'Aragosta' },
  { id: 'gambero', emoji: '🦐', label: 'Gambero' },
  { id: 'cigno', emoji: '🦢', label: 'Cigno' },
  { id: 'orso-polare', emoji: '🐻‍❄️', label: 'Orso polare' },
  { id: 'ippopotamo', emoji: '🦛', label: 'Ippopotamo' },
  { id: 'castoro', emoji: '🦫', label: 'Castoro' },
  { id: 'sirena', emoji: '🧜', label: 'Sirena' },
] as const;

export type Icon = (typeof ICONS)[number];

export const iconPath = (icon: Icon) => `icon:${icon.id}`;
export const iconOf = (path: string | null | undefined) => ICONS.find((i) => path === iconPath(i));
