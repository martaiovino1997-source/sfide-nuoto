// Genera le chiavi VAPID per le notifiche push.
// Uso: node scripts/vapid-keys.mjs
const { subtle } = globalThis.crypto;
const keys = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = await subtle.exportKey('jwk', keys.publicKey);
const privateKey = await subtle.exportKey('jwk', keys.privateKey);
const raw = new Uint8Array(await subtle.exportKey('raw', keys.publicKey));
const b64url = Buffer.from(raw).toString('base64url');
console.log('1) Secret VAPID_KEYS_JSON (Supabase > Edge Functions > Secrets):\n');
console.log(JSON.stringify({ publicKey, privateKey }));
console.log('\n2) Variabile VITE_VAPID_PUBLIC_KEY (Netlify):\n');
console.log(b64url);
