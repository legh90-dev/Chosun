/**
 * 서버 규칙(supabase/)을 진짜 PostgreSQL에서 시험하기 위한 준비. 매번 빈 DB를 새로 띄우고 끝나면 지운다.
 * Supabase가 미리 만들어 두는 것 가운데 우리가 쓰는 것만 흉내 낸다: 역할, auth.users, auth.uid(), 넉넉한 기본 권한.
 */
import { execFileSync } from 'node:child_process';
import { chownSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const BOOT = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;
const bin = (name) => {
  const root = '/usr/lib/postgresql';
  return join(root, readdirSync(root).sort((a, b) => b - a)[0], 'bin', name);
};

export async function startDb(port) {
  const dir = mkdtempSync(join(tmpdir(), 'chosun-db-'));
  // postgres는 root로 실행되지 않는다.
  const root = process.getuid() === 0;
  const id = (flag) => Number(execFileSync('id', [flag, 'postgres']).toString());
  const who = root ? { uid: id('-u'), gid: id('-g') } : {};
  if (root) chownSync(dir, who.uid, who.gid);
  const run = (name, args) => execFileSync(bin(name), args, { ...who, cwd: dir, stdio: 'ignore' });
  run('initdb', ['-D', join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8']);
  run('pg_ctl', ['-D', join(dir, 'data'), '-w', '-l', join(dir, 'log'), '-o', `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c fsync=off`, 'start']);
  const pool = new pg.Pool({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres', max: 20 });
  await pool.query(BOOT);
  for (const file of readdirSync('supabase/migrations').sort()) await pool.query(readFileSync(join('supabase/migrations', file), 'utf8'));
  /** 그 역할로 한 문장을 실행한다. 한 문장이 한 트랜잭션이다 */
  const as = async (role, user, sql, args = []) => {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
      await client.query(`set local role ${role}`);
      const { rows } = await client.query(sql, args);
      await client.query('commit');
      return rows;
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  };
  /** 이름 붙은 인자로 함수를 부른다. PostgREST와 같은 방식이다 */
  const rpc = async (role, user, name, args = {}) => {
    const keys = Object.keys(args);
    if (![name, ...keys].every((k) => /^[a-z_]+$/.test(k))) throw new Error('잘못된 이름');
    const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
    const { rows } = { rows: await as(role, user, `select * from public.${name}(${list})`, Object.values(args).map((v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v))) };
    return rows.length === 1 && Object.keys(rows[0]).length === 1 && name in rows[0] ? rows[0][name] : rows;
  };
  const stop = async () => {
    await pool.end();
    run('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  };
  return { pool, as, rpc, stop };
}

/** 가입 함수의 규칙을 그대로 쓰되, 로그인 서버 대신 auth.users에 적는다 */
export const signupDeps = ({ pool, rpc }) => ({
  check: (code, loginId) => rpc('service_role', null, 'signup_check', { code, new_login_id: loginId }),
  finish: (code, loginId, id) => rpc('service_role', null, 'signup_finish', { code, new_login_id: loginId, new_user_id: id }),
  createUser: async (email, password) => (await pool.query('insert into auth.users (email, password) values ($1, $2) on conflict do nothing returning id', [email, password])).rows[0]?.id ?? null,
  deleteUser: async (id) => void (await pool.query('delete from auth.users where id = $1', [id])),
});
