import { randomUUID } from 'node:crypto';
import { startDb, type Db } from './harness';
import { ADMIN, member, player, seedSettings } from './fixtures';

let db: Db;
beforeEach(async () => {
  db = await startDb();
  await seedSettings(db);
});
afterEach(() => db.close());

test('wrong code is rejected', async () => {
  await player(db, 'Squalo');
  const uid = randomUUID();
  const r = await db.as(uid).query('select join_team($1) as ok', ['SBAGLIATO']);
  expect(r.rows[0].ok).toBe(false);
  const p = await db.as(uid).query('select * from players');
  expect(p.rowCount).toBe(0);
});

test('right code grants access', async () => {
  await player(db, 'Squalo');
  const uid = await member(db);
  const p = await db.as(uid).query('select nickname from players');
  expect(p.rows.map((r) => r.nickname)).toEqual(['Squalo']);
});

test('create and claim', async () => {
  const { id } = await player(db, 'Squalo');
  const other = await member(db);
  await db.as(other).query('select claim_player($1)', [id]);
  const r = await db.as(other).query('select my_player_id() as id');
  expect(r.rows[0].id).toBe(id);
});

test('nickname is unique ignoring case and spaces', async () => {
  await player(db, 'Squalo');
  const uid = await member(db);
  await expect(db.as(uid).query(`select create_player(' squalo ', 'x.jpg', 1::smallint)`)).rejects.toThrow('Nickname già usato');
});

test('nickname is stored trimmed', async () => {
  const { uid } = await player(db, '  Tritone ');
  const r = await db.as(uid).query('select nickname from players');
  expect(r.rows[0].nickname).toBe('Tritone');
});

test('nickname length', async () => {
  const uid = await member(db);
  await expect(db.as(uid).query(`select create_player('A', 'x.jpg', 1::smallint)`)).rejects.toThrow(
    'Il nickname deve avere da 2 a 20 caratteri',
  );
  await expect(db.as(uid).query(`select create_player($1, 'x.jpg', 1::smallint)`, ['x'.repeat(21)])).rejects.toThrow(
    'Il nickname deve avere da 2 a 20 caratteri',
  );
});

test('non-member cannot create', async () => {
  await expect(db.as(randomUUID()).query(`select create_player('Squalo', 'x.jpg', 1::smallint)`)).rejects.toThrow(
    'Codice squadra richiesto',
  );
});

test('update profile renames and keeps uniqueness', async () => {
  const a = await player(db, 'Squalo');
  await player(db, 'Tritone');
  await db.as(a.uid).query(`select update_profile('Orca', 'p/new.jpg')`);
  const r = await db.query('select nickname, photo_path from players where id = $1', [a.id]);
  expect(r.rows[0]).toEqual({ nickname: 'Orca', photo_path: 'p/new.jpg' });
  await expect(db.as(a.uid).query(`select update_profile('TRITONE', 'p/new.jpg')`)).rejects.toThrow(
    'Nickname già usato',
  );
});

test('clients cannot write players directly', async () => {
  const a = await player(db, 'Squalo');
  await expect(db.as(a.uid).query(`update players set nickname = 'X'`)).rejects.toThrow();
});

test('admin changes team code', async () => {
  await db.as(randomUUID()).query(`select admin_set_team_code($1, 'NUOVO')`, [ADMIN]);
  const u = randomUUID();
  expect((await db.as(u).query(`select join_team('DELFINI') as ok`)).rows[0].ok).toBe(false);
  expect((await db.as(u).query(`select join_team('NUOVO') as ok`)).rows[0].ok).toBe(true);
  await expect(db.as(u).query(`select admin_set_team_code('NO', 'X')`)).rejects.toThrow('Codice admin non valido');
});

test('admin_check', async () => {
  const u = randomUUID();
  expect((await db.as(u).query(`select admin_check($1) as ok`, [ADMIN])).rows[0].ok).toBe(true);
  expect((await db.as(u).query(`select admin_check('NO') as ok`)).rows[0].ok).toBe(false);
});

test('removed players are not listed', async () => {
  const a = await player(db, 'Alfa');
  const b = await player(db, 'Beta');
  await db.query('update players set active = false where id = $1', [b.id]);
  const r = await db.as(a.uid).query('select nickname from players');
  expect(r.rows.map((x) => x.nickname)).toEqual(['Alfa']);
});
