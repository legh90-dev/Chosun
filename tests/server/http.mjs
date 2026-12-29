/**
 * 브라우저 시험에서 Supabase를 대신하는 작은 서버. 주소와 답의 모양만 흉내 내고, 규칙은 진짜 DB와 가입 함수가 맡는다.
 * 실제 Supabase의 로그인 서버를 시험하는 것이 아니다.
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { signup } from '../../supabase/functions/signup/signup.ts';
import { signupDeps } from './db.mjs';
import { playWith } from './playkit.mjs';

export async function startHttp(db, port, rand = Math.random) {
  const play = playWith(db, rand);
  const access = new Map();
  const refresh = new Map();
  /** limited면 이용 한도에 닿은 Supabase처럼 402로 답한다. 'play'면 게임 함수만 그렇다 */
  /** down이면 끊긴 것처럼 답하지 않는다. deaf면 처리는 하고 답만 잃는다. calls에는 불린 이름이 쌓인다 */
  const control = { down: false, deaf: false, limited: false, calls: [], expireAll: () => access.clear() };
  const grant = (user) => {
    const [a, r] = [randomUUID(), randomUUID()];
    access.set(a, user);
    refresh.set(r, user);
    return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer' };
  };
  const handle = async (req, url, body) => {
    const user = access.get((req.headers.authorization ?? '').replace('Bearer ', ''));
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const who = refresh.get(body.refresh_token);
        refresh.delete(body.refresh_token);
        return who ? [200, grant(who)] : [400, { error_code: 'refresh_token_not_found' }];
      }
      const { rows } = await db.pool.query('select id from auth.users where email = $1 and password = $2', [body.email, body.password]);
      return rows[0] ? [200, grant(rows[0].id)] : [400, { error_code: 'invalid_credentials' }];
    }
    if (url.pathname === '/functions/v1/signup') return [200, { result: await signup(body, signupDeps(db)) }];
    if (!user) return [401, { code: 'PGRST301', message: 'JWT expired' }];
    if (url.pathname === '/functions/v1/play') return [200, await play(user, body)];
    if (url.pathname === '/auth/v1/logout') return [204, null];
    const [, name] = url.pathname.match(/^\/rest\/v1\/(?:rpc\/)?([a-z_]+)$/);
    try {
      if (req.method === 'POST') return [200, await db.rpc('authenticated', user, name, body)];
      const order = url.searchParams.get('order');
      const columns = [url.searchParams.get('select'), order, name].filter(Boolean).join();
      if (!/^[a-z_,]+$/.test(columns)) throw new Error('잘못된 이름');
      return [200, await db.as('authenticated', user, `select ${url.searchParams.get('select')} from public.${name}${order ? ` order by ${order}` : ''}`)];
    } catch (e) {
      return [400, { code: e.code, message: e.message }];
    }
  };
  const server = createServer(async (req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') return res.writeHead(200, cors).end();
    if (control.down) return req.socket.destroy();
    const url = new URL(req.url, 'http://x');
    if (control.limited === true || (control.limited === 'play' && url.pathname.endsWith('/play'))) return res.writeHead(402, { ...cors, 'Content-Type': 'text/plain' }).end('quota exceeded');
    control.calls.push(url.pathname.split('/').at(-1));
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const [status, answer] = await handle(req, url, chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {});
    if (control.deaf) return req.socket.destroy();
    res.writeHead(status, cors).end(status === 204 ? undefined : JSON.stringify(answer));
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return { control, stop: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
