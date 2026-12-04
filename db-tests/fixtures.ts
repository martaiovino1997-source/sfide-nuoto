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
export async function player(db: Db, nickname: string) {
  const uid = await member(db);
  const r = await db.as(uid).query('select create_player($1, $2) as id', [nickname, `p/${nickname}.jpg`]);
  return { uid, id: r.rows[0].id as string };
}
