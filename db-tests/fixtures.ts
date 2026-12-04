import { randomUUID } from 'node:crypto';
import type { Db } from './harness';

export const TEAM = 'DELFINI';
export const ADMIN = 'ADMIN';

export async function seedSettings(db: Db) {
  await db.query(
    `insert into settings(id, team_code_hash, admin_code_hash)
     values (1, extensions.crypt($1, extensions.gen_salt('bf')), extensions.crypt($2, extensions.gen_salt('bf')))`,
    [TEAM, ADMIN],
  );
}

/** A fresh auth uid that has joined the team. */
export async function member(db: Db): Promise<string> {
  const uid = randomUUID();
  const r = await db.as(uid).query('select join_team($1) as ok', [TEAM]);
  if (!r.rows[0].ok) throw new Error('join failed');
  return uid;
}

/** A member with a player profile; returns { uid, id }. */
export async function player(db: Db, nickname: string, level = 1) {
  const uid = await member(db);
  const r = await db.as(uid).query('select create_player($1, $2, $3::smallint) as id', [nickname, `p/${nickname}.jpg`, level]);
  return { uid, id: r.rows[0].id as string };
}

/** Inserts active players directly (superuser); returns their ids in order. */
export async function rawPlayers(db: Db, n: number, lastDrawnAt: string | null = null): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await db.query(
      `insert into players(nickname, photo_path, last_drawn_at) values ($1, 'x.jpg', $2) returning id`,
      [`P${Math.random().toString(36).slice(2, 8)}`, lastDrawnAt],
    );
    ids.push(r.rows[0].id);
  }
  return ids;
}

/** Creates a past challenge between a and b with the given status. */
export async function pastChallenge(db: Db, week: string, a: string, b: string, status = 'completed') {
  const c = await db.query(
    `insert into challenges(week_start, status, created_at) values ($1, $2, $1::date + time '09:00') returning id`,
    [week, status],
  );
  const id = c.rows[0].id;
  await db.query(
    `insert into slots(challenge_id, slot, player_id, invited_at, response, active)
     values ($1, 1, $2, $4::date + time '09:00', 'accepted', true), ($1, 2, $3, $4::date + time '09:00', 'accepted', true)`,
    [id, a, b, week],
  );
  return id as string;
}
