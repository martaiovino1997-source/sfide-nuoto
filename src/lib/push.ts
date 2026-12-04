import { api } from './api';
import { installPlatform, isStandalone } from './platform';

export type PushResult = 'ok' | 'denied' | 'unsupported' | 'needs-install';

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Whether this phone already receives notifications. */
export function pushState(): 'on' | 'off' {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('pushOn')
    ? 'on'
    : 'off';
}

/** Asks permission and registers this phone for "estrazione" notifications. */
export async function enablePush(): Promise<PushResult> {
  if (installPlatform(navigator.userAgent, isStandalone()) === 'ios') return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''),
    }));
  await api.savePushSubscription(sub.toJSON());
  localStorage.setItem('pushOn', '1');
  return 'ok';
}
