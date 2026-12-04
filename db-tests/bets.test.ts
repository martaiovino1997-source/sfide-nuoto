import { randomUUID } from 'node:crypto';
import { startDb, type Db } from './harness';
import { ADMIN, player, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

const NOW = '2026-12-09T12:00:00Z';
type P = { uid: string; id: string };

const coins = async (p: P) => (await db.as(p.uid).query('select my_coins() as c')).rows[0].c as number;
const bet = (p: P, ch: string, on: P, amount: number) =>
  db.as(p.uid).query('select place_bet($1, $2, $3)', [ch, on.id, amount]);

/** X and Y drawn (with weekly +10), then bettors A, B, C join with 100 each. */
async function setup(extraBettors = 3) {
  const X = await player(db, 'Xeno');
  const Y = await player(db, 'Ypsilon');
  const ch = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id as string;
  const slot1 = (await db.query('select player_id from slots where challenge_id = $1 and slot = 1', [ch])).rows[0].player_id;
  const [p1, p2] = slot1 === X.id ? [X, Y] : [Y, X];
  const bettors: P[] = [];
  for (let i = 0; i < extraBettors; i++) bettors.push(await player(db, `Tifoso${i}`));
  return { ch, X, Y, p1, p2, bettors };
}
async function confirm(ch: string, ...ps: P[]) {
  for (const p of ps) await db.as(p.uid).query('select respond($1, true)', [ch]);
}
async function times(ch: string, by: P, tX: number, tY: number, X: P, p1: P) {
  const [t1, t2] = p1.id === X.id ? [tX, tY] : [tY, tX];
  await db.as(by.uid).query('select submit_times($1, $2, $3)', [ch, t1, t2]);
}

test('new player has 100', async () => {
  const a = await player(db, 'Alfa');
  expect(await coins(a)).toBe(100);
});

test('weekly draw gives 10 to everyone, substitutes do not', async () => {
  const a = await player(db, 'Alfa');
  const b = await player(db, 'Beta');
  const c = await player(db, 'Gamma');
  const ch = (await db.query(`select draw_pair('2026-12-07', $1) as id`, [NOW])).rows[0].id;
  for (const p of [a, b, c]) expect(await coins(p)).toBe(110);
  const s = (await db.query('select id from slots where challenge_id = $1 and slot = 1', [ch])).rows[0].id;
  await db.query('select substitute($1, $2)', [s, NOW]);
  for (const p of [a, b, c]) expect(await coins(p)).toBe(110);
});

test('placing a bet takes the coins', async () => {
  const { ch, X, bettors: [A] } = await setup(1);
  await bet(A, ch, X, 30);
  expect(await coins(A)).toBe(70);
});

test('bet validation', async () => {
  const { ch, X, bettors: [A, B] } = await setup(2);
  await expect(bet(A, ch, X, 0)).rejects.toThrow('Puntata non valida');
  await expect(bet(A, ch, X, -5)).rejects.toThrow('Puntata non valida');
  await expect(bet(A, ch, X, 101)).rejects.toThrow('Non hai abbastanza bracciate');
  await expect(bet(A, ch, B, 10)).rejects.toThrow('Puoi puntare solo su uno dei due sfidanti');
  await bet(A, ch, X, 10);
  await expect(bet(A, ch, X, 10)).rejects.toThrow('Hai già puntato su questa sfida');
  expect(await coins(A)).toBe(90);
});

test('bets close when the challenge is completed', async () => {
  const { ch, X, Y, p1, bettors: [A] } = await setup(1);
  await confirm(ch, X, Y);
  await times(ch, A, 3000, 3100, X, p1);
  await expect(bet(A, ch, X, 10)).rejects.toThrow('Le scommesse sono chiuse');
});

test('challengers cannot bet', async () => {
  const { ch, X, Y } = await setup(0);
  await expect(bet(X, ch, X, 10)).rejects.toThrow('Gli sfidanti non puntano');
  await expect(bet(Y, ch, X, 10)).rejects.toThrow('Gli sfidanti non puntano');
});

test('winners split the losers pool', async () => {
  const { ch, X, Y, p1, bettors: [A, B, C] } = await setup(3);
  await bet(A, ch, X, 30);
  await bet(B, ch, X, 10);
  await bet(C, ch, Y, 20);
  await confirm(ch, X, Y);
  await times(ch, A, 3000, 3100, X, p1);
  expect([await coins(A), await coins(B), await coins(C)]).toEqual([115, 105, 80]);
  const r = await db.as(A.uid).query('select bettor_nickname, status, payout from bet_board where challenge_id = $1 order by bettor_nickname', [ch]);
  expect(r.rows).toEqual([
    { bettor_nickname: 'Tifoso0', status: 'won', payout: 45 },
    { bettor_nickname: 'Tifoso1', status: 'won', payout: 15 },
    { bettor_nickname: 'Tifoso2', status: 'lost', payout: 0 },
  ]);
});

test('draw refunds everyone', async () => {
  const { ch, X, Y, p1, bettors: [A, C] } = await setup(2);
  await bet(A, ch, X, 30);
  await bet(C, ch, Y, 20);
  await confirm(ch, X, Y);
  await times(ch, A, 3000, 3000, X, p1);
  expect([await coins(A), await coins(C)]).toEqual([100, 100]);
});

test('nobody on the winner: losers lose everything', async () => {
  const { ch, X, Y, p1, bettors: [A] } = await setup(1);
  await bet(A, ch, Y, 30);
  await confirm(ch, X, Y);
  await times(ch, A, 3000, 3100, X, p1);
  expect(await coins(A)).toBe(70);
});

test('settlement is recomputed when times change', async () => {
  const { ch, X, Y, p1, bettors: [A, B, C] } = await setup(3);
  await bet(A, ch, X, 30);
  await bet(B, ch, X, 10);
  await bet(C, ch, Y, 20);
  await confirm(ch, X, Y);
  await times(ch, A, 3000, 3100, X, p1);
  await times(ch, A, 3200, 3100, X, p1); // correction: Y wins
  expect([await coins(A), await coins(B), await coins(C)]).toEqual([70, 90, 140]);
  await times(ch, A, 3200, 3100, X, p1); // same times again: nothing changes
  expect([await coins(A), await coins(B), await coins(C)]).toEqual([70, 90, 140]);
});

test('substituted challenger refunds bets on them', async () => {
  const { ch, X, Y, bettors: [A] } = await setup(3);
  await bet(A, ch, Y, 30);
  await db.as(Y.uid).query('select respond($1, false)', [ch]);
  expect(await coins(A)).toBe(100);
  const r = await db.query('select status from bets where challenge_id = $1', [ch]);
  expect(r.rows[0].status).toBe('refunded');
  const newcomer = (
    await db.query('select player_id from slots where challenge_id = $1 and active and player_id not in ($2, $3)', [ch, X.id, Y.id])
  ).rows[0].player_id as string;
  if (newcomer !== A.id) {
    await bet(A, ch, { uid: '', id: newcomer }, 10); // A may bet again, on the newcomer
    expect(await coins(A)).toBe(90);
  }
});

test('bettor drawn as substitute is refunded and cannot bet', async () => {
  const { ch, X, Y, bettors: [A] } = await setup(1);
  await bet(A, ch, X, 30);
  await db.as(Y.uid).query('select respond($1, false)', [ch]); // A is the only one left
  expect(await coins(A)).toBe(100);
  await expect(bet(A, ch, X, 10)).rejects.toThrow('Gli sfidanti non puntano');
});

test('skipped challenge refunds', async () => {
  const { ch, X, bettors: [A] } = await setup(1);
  await bet(A, ch, X, 30);
  await db.query(`insert into weeks(week_start, draw_at) values ('2026-12-14', '2026-12-15T09:00Z')`);
  await db.query(`select tick('2026-12-15T10:00Z')`);
  expect((await db.query('select status from challenges where id = $1', [ch])).rows[0].status).toBe('skipped');
  expect(await coins(A)).toBe(100 + 10);
});

test('removed bettor is refunded and leaves coin standings', async () => {
  const { ch, X, bettors: [A, B] } = await setup(2);
  await bet(A, ch, X, 30);
  await db.as(randomUUID()).query('select admin_remove_player($1, $2)', [ADMIN, A.id]);
  expect((await db.query(`select coalesce(sum(amount), 0)::int as c from coin_ledger where player_id = $1`, [A.id])).rows[0].c).toBe(100);
  const r = await db.as(B.uid).query('select nickname from standings_coins');
  expect(r.rows.map((x) => x.nickname)).not.toContain('Tifoso0');
});

test('coin standings ordered by coins', async () => {
  const { ch, X, bettors: [A, B] } = await setup(2);
  await bet(A, ch, X, 30);
  const r = await db.as(B.uid).query('select nickname, coins, rank from standings_coins order by rank, nickname');
  expect(r.rows[0]).toMatchObject({ coins: 110, rank: 1 });
  expect(r.rows.at(-1)).toMatchObject({ nickname: 'Tifoso0', coins: 70 });
});

test('bet_board and standings_coins hidden from non members, tables not readable', async () => {
  const { ch, X, bettors: [A] } = await setup(1);
  await bet(A, ch, X, 30);
  const u = randomUUID();
  expect((await db.as(u).query('select * from bet_board')).rowCount).toBe(0);
  expect((await db.as(u).query('select * from standings_coins')).rowCount).toBe(0);
  await expect(db.as(A.uid).query('select * from bets')).rejects.toThrow('permission denied');
  await expect(db.as(A.uid).query('select * from coin_ledger')).rejects.toThrow('permission denied');
  await expect(db.as(A.uid).query(`insert into coin_ledger(player_id, amount, reason) values ($1, 1000, 'start')`, [A.id])).rejects.toThrow('permission denied');
});

test('a phone that already has a profile cannot create another one to farm coins', async () => {
  const a = await player(db, 'Alfa');
  await expect(
    db.as(a.uid).query(`select create_player('Alt', 'x.jpg', 1::smallint)`),
  ).rejects.toThrow('Hai già un profilo');
  const n = await db.query(`select count(*)::int as n from players where nickname = 'Alt'`);
  expect(n.rows[0].n).toBe(0);
  expect(await coins(a)).toBe(100);
});
