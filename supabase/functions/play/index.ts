import { createClient } from 'npm:@supabase/supabase-js@2';
// 게임 규칙 묶음. `npm run build:play`가 play.ts와 src의 규칙으로 만든다.
import { MAX_BODY, play } from './bundle.js';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

// 서버 전용 키는 이 안에서만 쓰며 브라우저로 나가지 않는다.
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Max-Age': '86400', 'Content-Type': 'application/json' };
const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: HEADERS });
/** 우리 DB 함수가 일부러 알린 오류 */
class Told extends Error {}

const rpc = async (name: string, args: Record<string, unknown>) => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error.code === 'P0001' ? new Told(error.message) : error;
  return data;
};
/** 암호학적 난수. 0 이상 1 미만 */
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  // 누구인지는 서명된 로그인 표에서만 읽는다.
  const { data } = token ? await db.auth.getClaims(token).catch(() => ({ data: null })) : { data: null };
  const who = data?.claims?.sub;
  if (!who || data?.claims?.role !== 'authenticated') return answer(401, { error: 'signed_out' });
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return answer(200, { error: 'form' });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return answer(200, { error: 'form' });
    }
    return answer(200, await play(who, body, { rpc, rand }));
  } catch (e) {
    if (e instanceof Told) return answer(200, { error: e.message });
    console.error('play', e instanceof Error ? e.message : JSON.stringify(e));
    return answer(500, { error: 'server' });
  }
});
