// Edge Function: invia le notifiche push in coda nella tabella outbox.
// Chiamata ogni minuto da pg_cron (vedi 0004_platform.sql) con il secret PUSH_CRON_SECRET.
// Dentro usa la service role (fornita da Supabase alla funzione) per leggere outbox e iscrizioni.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.3';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Outbox = { id: number; kind: string; payload: Record<string, string> };

function message(o: Outbox): { title: string; body: string } | null {
  const p = o.payload;
  switch (o.kind) {
    case 'draw':
      return { title: '🏊 Estrazione!', body: `${p.p1} vs ${p.p2}, 50 stile libero` };
    case 'substitute':
      return { title: '🔄 Cambio in sfida', body: `${p.new} entra in sfida al posto di un compagno` };
    case 'confirmed':
      return { title: '✅ Sfida confermata', body: `${p.p1} vs ${p.p2}` };
    default:
      return null;
  }
}

let appServer: webpush.ApplicationServer | null = null;
async function server() {
  if (!appServer) {
    const keys = await webpush.importVapidKeys(JSON.parse(Deno.env.get('VAPID_KEYS_JSON')!), { extractable: false });
    appServer = await webpush.ApplicationServer.new({
      contactInformation: Deno.env.get('VAPID_CONTACT') ?? 'mailto:admin@example.com',
      vapidKeys: keys,
    });
  }
  return appServer;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_CRON_SECRET');
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) {
    return new Response('forbidden', { status: 403 });
  }
  const { data: queue } = await supabase.from('outbox').select('id, kind, payload').is('sent_at', null).order('id').limit(20);
  if (!queue?.length) return new Response('nothing to send');

  const { data: subs } = await supabase.from('push_subscriptions').select('endpoint, p256dh, auth');
  const app = await server();
  let sent = 0;
  for (const o of queue as Outbox[]) {
    const msg = message(o);
    if (msg) {
      for (const s of subs ?? []) {
        try {
          const subscriber = app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } });
          await subscriber.pushTextMessage(JSON.stringify(msg), {});
          sent++;
        } catch (e) {
          if (e instanceof webpush.PushMessageError && e.isGone()) {
            await supabase.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
          }
        }
      }
    }
    await supabase.from('outbox').update({ sent_at: new Date().toISOString() }).eq('id', o.id);
  }
  return new Response(`sent ${sent}`);
});
