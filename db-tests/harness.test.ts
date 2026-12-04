import { startDb } from './harness';

test('auth.uid reflects as()', async () => {
  const db = await startDb();
  const r = await db.as('00000000-0000-0000-0000-000000000001').query('select auth.uid() as u');
  expect(r.rows[0].u).toBe('00000000-0000-0000-0000-000000000001');
  await db.close();
});
