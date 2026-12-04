import { randomUUID } from 'node:crypto';
import { startDb, type Db } from './harness';
import { ADMIN, member, player, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

const NOW = '2026-12-09T12:00:00Z';
const levelOf = async (id: string) => (await db.query('select level from players where id = $1', [id])).rows[0].level;

test('create_player stores the level', async () => {
  const a = await player(db, 'Alfa', 3);
  expect(await levelOf(a.id)).toBe(3);
});

test('invalid level is rejected', async () => {
  const uid = await member(db);
  await expect(db.as(uid).query(`select create_player('Alfa', 'x.jpg', 4::smallint)`)).rejects.toThrow('Livello non valido');
  await expect(db.as(uid).query(`select create_player('Alfa', 'x.jpg', null)`)).rejects.toThrow('Livello non valido');
});

test('the old two-argument create_player is gone', async () => {
  const uid = await member(db);
  await expect(db.as(uid).query(`select create_player('Alfa', 'x.jpg')`)).rejects.toThrow();
});

test('update_profile does not change the level', async () => {
  const a = await player(db, 'Alfa', 0);
  await db.as(a.uid).query(`select update_profile('Alfa2', null)`);
  expect(await levelOf(a.id)).toBe(0);
});

test('admin_set_level', async () => {
  const a = await player(db, 'Alfa', 0);
  await db.as(randomUUID()).query('select admin_set_level($1, $2, 3::smallint)', [ADMIN, a.id]);
  expect(await levelOf(a.id)).toBe(3);
  await expect(db.as(randomUUID()).query(`select admin_set_level('NO', $1, 1::smallint)`, [a.id])).rejects.toThrow('Codice admin non valido');
  await expect(db.as(randomUUID()).query('select admin_set_level($1, $2, 9::smallint)', [ADMIN, a.id])).rejects.toThrow('Livello non valido');
});

test('slots remember the level at draw time', async () => {
  const a = await player(db, 'Alfa', 0);
  const b = await player(db, 'Beta', 3);
  const id = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
  const r = await db.query('select player_id, level from slots where challenge_id = $1', [id]);
  const lv = Object.fromEntries(r.rows.map((x) => [x.player_id, x.level]));
  expect(lv[a.id]).toBe(0);
  expect(lv[b.id]).toBe(3);
});
