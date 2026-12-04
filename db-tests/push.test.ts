import { randomUUID } from 'node:crypto';
import { startDb, type Db } from './harness';
import { player, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

test('member saves a push subscription, saving again updates it', async () => {
  const a = await player(db, 'Alfa');
  await db.as(a.uid).query(`select save_push_subscription('https://push/1', 'k1', 'a1')`);
  await db.as(a.uid).query(`select save_push_subscription('https://push/1', 'k2', 'a2')`);
  const r = await db.query('select endpoint, player_id, p256dh, auth from push_subscriptions');
  expect(r.rows).toEqual([{ endpoint: 'https://push/1', player_id: a.id, p256dh: 'k2', auth: 'a2' }]);
});

test('non member cannot save a subscription', async () => {
  await expect(db.as(randomUUID()).query(`select save_push_subscription('https://push/1', 'k', 'a')`)).rejects.toThrow(
    'Codice squadra richiesto',
  );
});

test('clients cannot read subscriptions', async () => {
  const a = await player(db, 'Alfa');
  await expect(db.as(a.uid).query('select * from push_subscriptions')).rejects.toThrow('permission denied');
});
