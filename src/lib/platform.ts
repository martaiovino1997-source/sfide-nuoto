export type InstallPlatform = 'ios' | 'android' | 'installed' | 'other';

/** Which "add to home screen" instructions to show. */
export function installPlatform(ua: string, standalone: boolean): InstallPlatform {
  if (standalone) return 'installed';
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
