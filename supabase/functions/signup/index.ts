import { createClient } from 'npm:@supabase/supabase-js@2';
import { placeOf, signup } from './signup.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

// 서버 전용 키는 이 안에서만 쓰며 브라우저로 나가지 않는다.
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Content-Type': 'application/json' };
const SECRET = new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
/** 접속한 곳을 원래 주소를 알 수 없는 값으로 바꾼다. 앞에 적힌 주소는 보내는 쪽이 꾸밀 수 있으므로 문지기가 적은 것을 쓴다 */
const sourceOf = async (req: Request): Promise<string> => {
  const address = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const key = await crypto.subtle.importKey('raw', SECRET, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mark = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(placeOf(address))));
  return Array.from(mark.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
};
const call = async (name: string, args: Record<string, string>): Promise<string> => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data as string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  let result: string;
  try {
    const text = await req.text();
    if (text.length > 1000) return new Response(JSON.stringify({ result: 'server' }), { status: 413, headers: HEADERS });
    const source = await sourceOf(req);
    result = await signup(JSON.parse(text), {
      check: (loginId, email) => call('signup_open_check', { new_login_id: loginId, new_email: email, source }),
      open: (loginId, id) => call('signup_open', { new_login_id: loginId, new_user_id: id }),
      createUser: async (email, password) => {
        const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
        if (error?.code === 'email_exists') return 'taken';
        if (error?.code === 'weak_password') return 'password';
        if (error) throw error;
        return { id: data.user.id };
      },
      deleteUser: async (id) => {
        const { error } = await db.auth.admin.deleteUser(id);
        if (error) throw error;
      },
    });
  } catch (e) {
    console.error('signup', e instanceof Error ? e.message : JSON.stringify(e));
    result = 'server';
  }
  return new Response(JSON.stringify({ result }), { headers: HEADERS });
});
