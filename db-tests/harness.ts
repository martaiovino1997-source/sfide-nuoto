import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { PORT, TEMPLATE_DB } from './config';

export interface Db {
  /** Runs SQL as the superuser (bypasses RLS). */
  query(sql: string, params?: unknown[]): Promise<pg.QueryResult>;
  /** Returns a Db that runs every query as an API user: role authenticated with that auth uid, or anon when null. */
  as(authUid: string | null): Db;
  /** Opens an extra superuser connection to the same database (for concurrency tests). */
  connect(): Promise<pg.Client>;
  close(): Promise<void>;
}

const conn = (database: string) => ({ host: '127.0.0.1', port: PORT, user: 'postgres', database });

export async function startDb(): Promise<Db> {
  const name = 't_' + randomUUID().replace(/-/g, '');
  const admin = new pg.Client(conn('postgres'));
  await admin.connect();
  await admin.query(`create database ${name} template ${TEMPLATE_DB}`);
  await admin.end();

  const client = new pg.Client(conn(name));
  await client.connect();
  const extra: pg.Client[] = [];

  const asUser = (uid: string | null): Db => ({
    async query(sql, params) {
      await client.query('begin');
      try {
        await client.query(uid ? 'set local role authenticated' : 'set local role anon');
        await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
        const r = await client.query(sql, params as unknown[]);
        await client.query('commit');
        return r;
      } catch (e) {
        await client.query('rollback');
        throw e;
      }
    },
    as: asUser,
    connect: db.connect,
    close: db.close,
  });

  const db: Db = {
    query: (sql, params) => client.query(sql, params as unknown[]),
    as: asUser,
    async connect() {
      const c = new pg.Client(conn(name));
      await c.connect();
      extra.push(c);
      return c;
    },
    async close() {
      for (const c of extra) await c.end();
      await client.end();
      const a = new pg.Client(conn('postgres'));
      await a.connect();
      await a.query(`drop database ${name}`);
      await a.end();
    },
  };
  return db;
}
