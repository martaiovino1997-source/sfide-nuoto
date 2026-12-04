import { execFileSync } from 'node:child_process';
import { mkdtempSync, chmodSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { PORT, TEMPLATE_DB } from './config';

const BIN = '/usr/lib/postgresql/16/bin';
const MIGRATIONS = join(__dirname, '..', 'supabase', 'migrations');
// 0004 uses Supabase-only extensions (storage, pg_cron, pg_net): not applied locally.
const LOCAL_MIGRATIONS = /^\d{4}_(?!platform).*\.sql$/;

const STUBS = `
do $$ begin
  if not exists (select from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as
  $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
grant usage on schema auth, extensions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
`;

let dataDir = '';

function asPostgres(cmd: string, args: string[]) {
  return execFileSync('runuser', ['-u', 'postgres', '--', join(BIN, cmd), ...args], { stdio: 'pipe' });
}

export async function setup() {
  dataDir = mkdtempSync(join(tmpdir(), 'sfide-pg-'));
  chmodSync(dataDir, 0o777);
  execFileSync('chown', ['postgres', dataDir]);
  asPostgres('initdb', ['-D', dataDir, '-A', 'trust', '-U', 'postgres', '--no-locale', '-E', 'UTF8']);
  asPostgres('pg_ctl', ['-D', dataDir, '-o', `-p ${PORT} -k ${dataDir} -c max_connections=200`, '-w', 'start', '-l', join(dataDir, 'log')]);

  const admin = new pg.Client({ host: '127.0.0.1', port: PORT, user: 'postgres', database: 'postgres' });
  await admin.connect();
  await admin.query(`create database ${TEMPLATE_DB}`);
  await admin.end();

  const tpl = new pg.Client({ host: '127.0.0.1', port: PORT, user: 'postgres', database: TEMPLATE_DB });
  await tpl.connect();
  await tpl.query(STUBS);
  if (existsSync(MIGRATIONS)) {
    for (const f of readdirSync(MIGRATIONS).filter((f) => LOCAL_MIGRATIONS.test(f)).sort()) {
      try {
        await tpl.query(readFileSync(join(MIGRATIONS, f), 'utf8'));
      } catch (e) {
        await tpl.end();
        await teardown();
        throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
      }
    }
  }
  await tpl.end();
}

export async function teardown() {
  if (dataDir) asPostgres('pg_ctl', ['-D', dataDir, '-m', 'immediate', 'stop']);
}
