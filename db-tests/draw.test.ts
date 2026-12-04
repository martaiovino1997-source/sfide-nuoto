import { startDb, type Db } from './harness';
import { pastChallenge, rawPlayers, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

async function localDraws(week: string, now: string, n = 200): Promise<string[]> {
  const r = await db.query(
    `select to_char(pick_draw_at($1, $2) at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI') as l
     from generate_series(1, $3)`,
    [week, now, n],
  );
  return r.rows.map((x) => x.l);
}

function expectInWeek(draws: string[], first: string, last: string) {
  for (const l of draws) {
    const [day, hm] = l.split(' ');
    expect(day >= first && day <= last).toBe(true);
    expect(hm >= '08:00' && hm < '21:00').toBe(true);
  }
  expect(new Set(draws.map((l) => l.split(' ')[0])).size).toBeGreaterThanOrEqual(5);
}

test('draw_at in window', async () => {
  expectInWeek(await localDraws('2026-12-07', '2026-12-06T23:00Z'), '2026-12-07', '2026-12-13');
});

test('draw_at in window across DST', async () => {
  expectInWeek(await localDraws('2027-03-22', '2027-03-21T23:00Z'), '2027-03-22', '2027-03-28');
  expectInWeek(await localDraws('2027-10-25', '2027-10-24T22:00Z'), '2027-10-25', '2027-10-31');
});

test('draw_at respects now', async () => {
  // Sunday 13 Dec 2026, 20:59 Rome = 19:59Z
  const r = await db.query(`select pick_draw_at('2026-12-07', '2026-12-13T19:59Z') as d`);
  expect(new Date(r.rows[0].d).toISOString()).toBe('2026-12-13T19:59:00.000Z');
  const n = await db.query(`select pick_draw_at('2026-12-07', '2026-12-13T20:00Z') as d`);
  expect(n.rows[0].d).toBeNull();
});

test('week_start_of uses Rome time', async () => {
  // Sunday 23:30 UTC is already Monday in Rome
  const r = await db.query(`select week_start_of('2026-12-13T23:30Z')::text as w, week_start_of('2026-12-13T22:30Z')::text as v`);
  expect(r.rows[0]).toEqual({ w: '2026-12-14', v: '2026-12-07' });
});

const NOW = '2026-12-09T12:00:00Z'; // Wednesday
const count = async () => Number((await db.query('select count(*) from challenges')).rows[0].count);

test('first tick schedules a secret draw time in the future', async () => {
  await rawPlayers(db, 4);
  await db.query('select tick($1)', [NOW]);
  const w = await db.query('select week_start::text, draw_at, drawn from weeks');
  expect(w.rows).toHaveLength(1);
  expect(w.rows[0].week_start).toBe('2026-12-07');
  expect(new Date(w.rows[0].draw_at) >= new Date(NOW)).toBe(true);
  await expect(db.as('00000000-0000-0000-0000-000000000009').query('select * from weeks')).rejects.toThrow();
});

test('no draw before draw_at', async () => {
  await rawPlayers(db, 4);
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz + interval '1 day')`, [NOW]);
  await db.query('select tick($1)', [NOW]);
  expect(await count()).toBe(0);
});

test('draw happens after draw_at', async () => {
  await rawPlayers(db, 5);
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz - interval '1 minute')`, [NOW]);
  await db.query('select tick($1)', [NOW]);
  const c = await db.query('select id, status, week_start::text from challenges');
  expect(c.rows).toHaveLength(1);
  expect(c.rows[0].status).toBe('pending');
  const s = await db.query('select slot, player_id, response from slots where active order by slot');
  expect(s.rows.map((r) => r.slot)).toEqual([1, 2]);
  expect(s.rows[0].player_id).not.toBe(s.rows[1].player_id);
  expect(s.rows.every((r) => r.response === 'pending')).toBe(true);
  const o = await db.query(`select kind, payload from outbox`);
  expect(o.rows).toHaveLength(1);
  expect(o.rows[0].kind).toBe('draw');
  expect(o.rows[0].payload.challenge_id).toBe(c.rows[0].id);
  expect((await db.query('select drawn from weeks')).rows[0].drawn).toBe(true);
  const drawn = await db.query('select count(*) from players where last_drawn_at = $1', [NOW]);
  expect(Number(drawn.rows[0].count)).toBe(2);
});

test('tick is idempotent', async () => {
  await rawPlayers(db, 5);
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz - interval '1 minute')`, [NOW]);
  await db.query('select tick($1)', [NOW]);
  await db.query('select tick($1)', [NOW]);
  expect(await count()).toBe(1);
});

test('tick is safe in parallel', async () => {
  await rawPlayers(db, 5);
  const a = await db.connect();
  const b = await db.connect();
  // no weeks row yet: both ticks race to create it and draw
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz - interval '1 minute')`, [NOW]);
  await Promise.all([a.query('select tick($1)', [NOW]), b.query('select tick($1)', [NOW]), a.query('select tick($1)', [NOW])]);
  expect(await count()).toBe(1);
});

test('fewer than 2 players waits for the second one', async () => {
  await rawPlayers(db, 1);
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz - interval '1 minute')`, [NOW]);
  await db.query('select tick($1)', [NOW]);
  expect(await count()).toBe(0);
  expect((await db.query('select drawn from weeks')).rows[0].drawn).toBe(false);
  await rawPlayers(db, 1);
  await db.query(`select tick($1::timestamptz + interval '5 minutes')`, [NOW]);
  expect(await count()).toBe(1);
});

test('rotation favours never drawn', async () => {
  const recent = await rawPlayers(db, 8, '2026-12-08T12:00Z');
  const fresh = await rawPlayers(db, 2, null);
  const c = await db.connect();
  const hits = new Map<string, number>();
  for (let i = 0; i < 300; i++) {
    await c.query('begin');
    const id = (await c.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
    const r = await c.query('select player_id from slots where challenge_id = $1', [id]);
    for (const row of r.rows) hits.set(row.player_id, (hits.get(row.player_id) ?? 0) + 1);
    await c.query('rollback');
  }
  const avg = (ids: string[]) => ids.reduce((s, id) => s + (hits.get(id) ?? 0), 0) / ids.length;
  expect(avg(fresh)).toBeGreaterThan(3 * avg(recent));
});

test('no repeat of last pair', async () => {
  const [a, b] = await rawPlayers(db, 3, '2026-12-01T12:00Z');
  await pastChallenge(db, '2026-11-30', a, b);
  const c = await db.connect();
  for (let i = 0; i < 50; i++) {
    await c.query('begin');
    const id = (await c.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
    const r = await c.query('select player_id from slots where challenge_id = $1', [id]);
    expect(r.rows).toHaveLength(2);
    const pair = new Set(r.rows.map((x) => x.player_id));
    expect(pair.has(a) && pair.has(b)).toBe(false);
    await c.query('rollback');
  }
});

test('previous unconfirmed challenge becomes skipped', async () => {
  const [a, b] = await rawPlayers(db, 4);
  const old = await pastChallenge(db, '2026-11-30', a, b, 'pending');
  const conf = await pastChallenge(db, '2026-11-23', a, b, 'confirmed');
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-07', $1::timestamptz - interval '1 minute')`, [NOW]);
  await db.query('select tick($1)', [NOW]);
  const r = await db.query('select id, status from challenges where id = any($1)', [[old, conf]]);
  const st = Object.fromEntries(r.rows.map((x) => [x.id, x.status]));
  expect(st[old]).toBe('skipped');
  expect(st[conf]).toBe('confirmed');
});
