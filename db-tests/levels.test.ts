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

test('update_profile keeps the level when none is given', async () => {
  const a = await player(db, 'Alfa', 0);
  await db.as(a.uid).query(`select update_profile('Alfa2', null)`);
  expect(await levelOf(a.id)).toBe(0);
});

test('a player changes their own level, and only to a valid one', async () => {
  const a = await player(db, 'Alfa', 0);
  await db.as(a.uid).query(`select update_profile('Alfa', null, 2::smallint)`);
  expect(await levelOf(a.id)).toBe(2);
  await expect(db.as(a.uid).query(`select update_profile('Alfa', null, 7::smallint)`)).rejects.toThrow('Livello non valido');
  expect(await levelOf(a.id)).toBe(2);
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

async function race(week: string, a: string, ta: number, b: string, tb: number) {
  const c = await db.query(
    `insert into challenges(week_start, status, created_at) values ($1, 'completed', $1::date + time '09:00') returning id`,
    [week],
  );
  const id = c.rows[0].id;
  await db.query(
    `insert into slots(challenge_id, slot, player_id, invited_at, response, active, time_cs)
     values ($1, 1, $2, now(), 'accepted', true, $4), ($1, 2, $3, now(), 'accepted', true, $5)`,
    [id, a, b, ta, tb],
  );
  return id as string;
}

test('level factor favours similar levels', async () => {
  const a = await player(db, 'Ref', 3);
  const fast: string[] = [];
  const slow: string[] = [];
  for (let i = 0; i < 4; i++) fast.push((await player(db, `Fast${i}`, 3)).id);
  for (let i = 0; i < 4; i++) slow.push((await player(db, `Slow${i}`, 0)).id);
  const r = await db.query(
    `select pick_player(array[$1]::uuid[], $2, $1) as p from generate_series(1, 400)`,
    [a.id, NOW],
  );
  const picks = r.rows.map((x) => x.p);
  const n = (ids: string[]) => picks.filter((p) => ids.includes(p)).length;
  expect(n(fast)).toBeGreaterThan(4 * n(slow));
  expect(n(slow)).toBeGreaterThan(0);
});

test('no one is excluded by level', async () => {
  await player(db, 'Fast', 3);
  await player(db, 'Slow', 0);
  const id = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
  expect(id).not.toBeNull();
});

test('substitute uses the level of the remaining challenger', async () => {
  await player(db, 'Fast', 3);
  const b = await player(db, 'Other', 3);
  const id = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
  for (let i = 0; i < 4; i++) await player(db, `F${i}`, 3);
  for (let i = 0; i < 4; i++) await player(db, `S${i}`, 0);
  const counts = { fast: 0, slow: 0 };
  const c = await db.connect();
  for (let i = 0; i < 150; i++) {
    await c.query('begin');
    const target = (await c.query(`select id from slots where challenge_id = $1 and active and player_id = $2`, [id, b.id])).rows[0].id;
    await c.query(`select substitute($1, $2)`, [target, NOW]);
    const lv = (await c.query(`select level from slots where challenge_id = $1 and active and slot = (select slot from slots where id = $2)`, [id, target])).rows[0].level;
    if (lv === 3) counts.fast++;
    else counts.slow++;
    await c.query('rollback');
  }
  expect(counts.fast).toBeGreaterThan(4 * counts.slow);
});

test('bonus for beating a higher level', async () => {
  const slow = await player(db, 'Lento', 0);
  const fast = await player(db, 'Veloce', 3);
  await race('2026-11-02', slow.id, 3000, fast.id, 3100); // 104 beats Freccia Rossa: 3 + 3
  await race('2026-11-09', fast.id, 2900, slow.id, 3200); // Freccia Rossa beats 104: 3
  const r = await db.as(slow.uid).query('select nickname, points, level from standings_points order by nickname');
  expect(r.rows).toEqual([
    { nickname: 'Lento', points: 6, level: 0 },
    { nickname: 'Veloce', points: 3, level: 3 },
  ]);
});

test('level change does not rewrite past points', async () => {
  const slow = await player(db, 'Lento', 0);
  const fast = await player(db, 'Veloce', 3);
  await race('2026-11-02', slow.id, 3000, fast.id, 3100);
  await db.query('update players set level = 3 where id = $1', [slow.id]);
  const r = await db.as(slow.uid).query(`select points, level from standings_points where nickname = 'Lento'`);
  expect(r.rows[0]).toEqual({ points: 6, level: 3 });
});

test('feed and fastest show levels', async () => {
  const slow = await player(db, 'Lento', 0);
  const fast = await player(db, 'Veloce', 2);
  await race('2026-11-02', slow.id, 3000, fast.id, 3100);
  const f = await db.as(slow.uid).query('select p1_level, p2_level from challenge_feed');
  expect(f.rows[0]).toEqual({ p1_level: 0, p2_level: 2 });
  const s = await db.as(slow.uid).query('select nickname, level from standings_fastest order by nickname');
  expect(s.rows).toEqual([{ nickname: 'Lento', level: 0 }, { nickname: 'Veloce', level: 2 }]);
});
