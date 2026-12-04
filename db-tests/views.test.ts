import { randomUUID } from 'node:crypto';
import { startDb, type Db } from './harness';
import { pastChallenge, player, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

async function race(week: string, a: string, ta: number, b: string, tb: number) {
  const id = await pastChallenge(db, week, a, b, 'completed');
  await db.query(`update slots set time_cs = case slot when 1 then $2::int else $3::int end where challenge_id = $1`, [id, ta, tb]);
  return id;
}

test('points: win 3, draw 1, loss 0, ordering and ranks', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  const C = await player(db, 'Gamma');
  const D = await player(db, 'Delta');
  await race('2026-11-02', A.id, 3000, B.id, 3100); // A win
  await race('2026-11-09', B.id, 2900, C.id, 2900); // draw
  await race('2026-11-16', C.id, 3050, A.id, 3200); // C win
  const r = await db.as(A.uid).query('select nickname, played, wins, draws, losses, points, best_cs, rank from standings_points order by rank, nickname');
  expect(r.rows).toEqual([
    { nickname: 'Gamma', played: 2, wins: 1, draws: 1, losses: 0, points: 4, best_cs: 2900, rank: 1 },
    { nickname: 'Alfa', played: 2, wins: 1, draws: 0, losses: 1, points: 3, best_cs: 3000, rank: 2 },
    { nickname: 'Beta', played: 2, wins: 0, draws: 1, losses: 1, points: 1, best_cs: 2900, rank: 3 },
    { nickname: 'Delta', played: 0, wins: 0, draws: 0, losses: 0, points: 0, best_cs: null, rank: 4 },
  ]);
  void D;
});

test('points tie broken by wins then best time', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  const C = await player(db, 'Gamma');
  const D = await player(db, 'Delta');
  // A: 1 win (3 pts). B: 3 draws (3 pts) → A ahead on wins.
  await race('2026-11-02', A.id, 3000, C.id, 3300);
  await race('2026-11-09', B.id, 3100, C.id, 3100);
  await race('2026-11-16', B.id, 3100, D.id, 3100);
  await race('2026-11-23', B.id, 3100, D.id, 3100);
  // C: 1 draw (1), D: 2 draws (2)
  const r = await db.as(A.uid).query('select nickname from standings_points order by rank');
  expect(r.rows.map((x) => x.nickname)).toEqual(['Alfa', 'Beta', 'Delta', 'Gamma']);
});

test('pending or skipped challenges do not count', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  await pastChallenge(db, '2026-11-02', A.id, B.id, 'confirmed');
  await pastChallenge(db, '2026-11-09', A.id, B.id, 'skipped');
  const r = await db.as(A.uid).query('select sum(played)::int as n from standings_points');
  expect(r.rows[0].n).toBe(0);
});

test('fastest: best time ascending, no time last', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  const C = await player(db, 'Gamma');
  await race('2026-11-02', A.id, 3000, B.id, 2950);
  await race('2026-11-09', A.id, 2800, B.id, 3100);
  const r = await db.as(C.uid).query('select nickname, best_cs, rank from standings_fastest');
  expect(r.rows).toEqual([
    { nickname: 'Alfa', best_cs: 2800, rank: 1 },
    { nickname: 'Beta', best_cs: 2950, rank: 2 },
    { nickname: 'Gamma', best_cs: null, rank: null },
  ]);
});

test('removed players leave standings but stay in feed', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  await race('2026-11-02', A.id, 3000, B.id, 2950);
  await db.query('update players set active = false where id = $1', [B.id]);
  const r = await db.as(A.uid).query('select nickname from standings_points');
  expect(r.rows.map((x) => x.nickname)).toEqual(['Alfa']);
  const f = await db.as(A.uid).query('select p2_nickname from challenge_feed');
  expect(f.rows[0].p2_nickname).toBe('Beta');
});

test('non-member sees nothing', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  await race('2026-11-02', A.id, 3000, B.id, 2950);
  const u = randomUUID();
  for (const v of ['standings_points', 'standings_fastest', 'challenge_feed']) {
    expect((await db.as(u).query(`select * from ${v}`)).rowCount).toBe(0);
  }
});

test('feed shows substitute, newest first, with entered_by', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  const C = await player(db, 'Gamma');
  await race('2026-11-02', A.id, 3000, B.id, 2950);
  const id = await pastChallenge(db, '2026-11-09', A.id, B.id, 'pending');
  await db.query(`update slots set active = false, response = 'declined' where challenge_id = $1 and slot = 2`, [id]);
  await db.query(`insert into slots(challenge_id, slot, player_id, invited_at) values ($1, 2, $2, now())`, [id, C.id]);
  await db.query(`update challenges set entered_by = $1 where week_start = '2026-11-02'`, [A.id]);
  const f = await db.as(A.uid).query('select id, week_start::text, status, p1_nickname, p1_response, p2_nickname, p2_response, p1_time_cs, p2_time_cs, entered_by_nickname from challenge_feed');
  expect(f.rows).toHaveLength(2);
  expect(f.rows[0]).toMatchObject({ id, status: 'pending', p1_nickname: 'Alfa', p1_response: 'accepted', p2_nickname: 'Gamma', p2_response: 'pending' });
  expect(f.rows[1]).toMatchObject({ week_start: '2026-11-02', p1_time_cs: 3000, p2_time_cs: 2950, entered_by_nickname: 'Alfa' });
});

test('skipped challenge with a missing slot still appears in feed', async () => {
  const A = await player(db, 'Alfa');
  const B = await player(db, 'Beta');
  const id = await pastChallenge(db, '2026-11-09', A.id, B.id, 'skipped');
  await db.query(`update slots set active = false, response = 'declined' where challenge_id = $1 and slot = 2`, [id]);
  const f = await db.as(A.uid).query('select status, p1_nickname, p2_nickname from challenge_feed');
  expect(f.rows).toEqual([{ status: 'skipped', p1_nickname: 'Alfa', p2_nickname: null }]);
});
