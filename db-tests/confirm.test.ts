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
type P = { uid: string; id: string };

/** Creates n players and a drawn challenge at NOW; returns challenge id and the two invited players. */
async function setup(n: number) {
  const ps: P[] = [];
  for (let i = 0; i < n; i++) ps.push(await player(db, `Nuotatore${i}`));
  const id = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id as string;
  const s = await db.query('select slot, player_id from slots where challenge_id = $1 and active order by slot', [id]);
  const byId = (pid: string) => ps.find((p) => p.id === pid)!;
  const others = ps.filter((p) => !s.rows.some((r) => r.player_id === p.id));
  return { id, a: byId(s.rows[0].player_id), b: byId(s.rows[1].player_id), others };
}
const status = async (id: string) => (await db.query('select status from challenges where id = $1', [id])).rows[0].status;
const active = async (id: string) =>
  (await db.query('select slot, player_id, response from slots where challenge_id = $1 and active order by slot', [id])).rows;

test('both accept confirms', async () => {
  const { id, a, b } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  expect(await status(id)).toBe('pending');
  await db.as(b.uid).query('select respond($1, true)', [id]);
  expect(await status(id)).toBe('confirmed');
  const o = await db.query(`select payload from outbox where kind = 'confirmed'`);
  expect(o.rows).toHaveLength(1);
});

test('only invited can respond', async () => {
  const { id, others } = await setup(3);
  await expect(db.as(others[0].uid).query('select respond($1, true)', [id])).rejects.toThrow('Non sei tra i convocati');
});

test('decline brings substitute', async () => {
  const { id, a, b } = await setup(4);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.as(b.uid).query('select respond($1, false)', [id]);
  const s = await active(id);
  expect(s[0]).toMatchObject({ player_id: a.id, response: 'accepted' });
  expect(s[1].player_id).not.toBe(a.id);
  expect(s[1].player_id).not.toBe(b.id);
  expect(s[1].response).toBe('pending');
  const o = await db.query(`select payload from outbox where kind = 'substitute'`);
  expect(o.rows).toHaveLength(1);
  expect(await status(id)).toBe('pending');
  const declined = await db.query(`select response from slots where challenge_id = $1 and player_id = $2`, [id, b.id]);
  expect(declined.rows[0].response).toBe('declined');
});

test('cannot respond twice', async () => {
  const { id, a } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await expect(db.as(a.uid).query('select respond($1, false)', [id])).rejects.toThrow('Hai già risposto');
});

test('expiry after 48h', async () => {
  const { id, a, b } = await setup(4);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.query(`insert into weeks(week_start, draw_at, drawn) values ('2026-12-07', $1, true)`, [NOW]);
  await db.query(`select tick($1::timestamptz + interval '47 hours 59 minutes')`, [NOW]);
  expect((await active(id))[1].player_id).toBe(b.id);
  await db.query(`select tick($1::timestamptz + interval '48 hours')`, [NOW]);
  const s = await active(id);
  expect(s[1].player_id).not.toBe(b.id);
  expect(s[0].player_id).toBe(a.id);
  const exp = await db.query(`select response from slots where challenge_id = $1 and player_id = $2`, [id, b.id]);
  expect(exp.rows[0].response).toBe('expired');
});

test('no one left skips', async () => {
  const { id, a, b, others } = await setup(3);
  await db.as(b.uid).query('select respond($1, false)', [id]);
  expect((await active(id))[1].player_id).toBe(others[0].id);
  await db.as(others[0].uid).query('select respond($1, false)', [id]);
  expect(await status(id)).toBe('skipped');
  await expect(db.as(a.uid).query('select respond($1, true)', [id])).rejects.toThrow('La sfida non è più aperta');
});

test('removing an invited player triggers substitute', async () => {
  const { id, b } = await setup(4);
  await db.as(randomUUID()).query('select admin_remove_player($1, $2)', [ADMIN, b.id]);
  const s = await active(id);
  expect(s[1].player_id).not.toBe(b.id);
  expect((await db.query('select active from players where id = $1', [b.id])).rows[0].active).toBe(false);
  expect((await db.as(b.uid).query('select my_player_id() as p')).rows[0].p).toBeNull();
});

test('removing a player in a completed challenge keeps the result', async () => {
  const { id, a, b } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.as(b.uid).query('select respond($1, true)', [id]);
  await db.as(a.uid).query('select submit_times($1, 3100, 3200)', [id]);
  await db.as(randomUUID()).query('select admin_remove_player($1, $2)', [ADMIN, b.id]);
  expect((await active(id)).map((s) => s.player_id)).toEqual([a.id, b.id]);
});

test('times only when confirmed', async () => {
  const { id, a } = await setup(3);
  await expect(db.as(a.uid).query('select submit_times($1, 3100, 3200)', [id])).rejects.toThrow(
    'La sfida non è ancora confermata',
  );
});

test('submit and correct times', async () => {
  const { id, a, b, others } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.as(b.uid).query('select respond($1, true)', [id]);
  await db.as(others[0].uid).query('select submit_times($1, 3145, 3210)', [id]);
  let c = await db.query('select status, entered_by from challenges where id = $1', [id]);
  expect(c.rows[0]).toEqual({ status: 'completed', entered_by: others[0].id });
  expect((await db.query('select time_cs from slots where challenge_id = $1 and active order by slot', [id])).rows.map((r) => r.time_cs)).toEqual([3145, 3210]);
  await db.as(a.uid).query('select submit_times($1, 3100, 3210)', [id]);
  c = await db.query('select entered_by from challenges where id = $1', [id]);
  expect(c.rows[0].entered_by).toBe(a.id);
  expect((await db.query('select time_cs from slots where challenge_id = $1 and active order by slot', [id])).rows.map((r) => r.time_cs)).toEqual([3100, 3210]);
});

test('invalid time', async () => {
  const { id, a, b } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.as(b.uid).query('select respond($1, true)', [id]);
  await expect(db.as(a.uid).query('select submit_times($1, 0, 3200)', [id])).rejects.toThrow('Tempo non valido');
  await expect(db.as(a.uid).query('select submit_times($1, 3100, 60000)', [id])).rejects.toThrow('Tempo non valido');
});

test('member without profile cannot submit times', async () => {
  const { id, a, b } = await setup(3);
  await db.as(a.uid).query('select respond($1, true)', [id]);
  await db.as(b.uid).query('select respond($1, true)', [id]);
  const m = await member(db);
  await expect(db.as(m).query('select submit_times($1, 3100, 3200)', [id])).rejects.toThrow('Crea prima il tuo profilo');
});

test('admin_draw_now', async () => {
  for (let i = 0; i < 3; i++) await player(db, `N${i}`);
  const u = randomUUID();
  await db.as(u).query('select admin_draw_now($1)', [ADMIN]);
  expect(Number((await db.query('select count(*) from challenges')).rows[0].count)).toBe(1);
  await expect(db.as(u).query('select admin_draw_now($1)', [ADMIN])).rejects.toThrow('Estrazione già fatta questa settimana');
  await expect(db.as(u).query(`select admin_draw_now('NO')`)).rejects.toThrow('Codice admin non valido');
});

test('clients cannot call tick or draw_pair', async () => {
  const m = await member(db);
  await expect(db.as(m).query('select tick()')).rejects.toThrow('permission denied');
  await expect(db.as(m).query(`select draw_pair('2026-12-07', now())`)).rejects.toThrow('permission denied');
});

test('admin_draw_now works when the week was marked drawn without a challenge', async () => {
  for (let i = 0; i < 3; i++) await player(db, `N${i}`);
  await db.query(`insert into weeks(week_start, draw_at, drawn) values (week_start_of(now()), null, true)`);
  await db.as(randomUUID()).query('select admin_draw_now($1)', [ADMIN]);
  expect(Number((await db.query('select count(*) from challenges')).rows[0].count)).toBe(1);
});
