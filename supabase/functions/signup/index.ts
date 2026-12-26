import { createClient } from 'npm:@supabase/supabase-js@2';
import { signup } from './signup.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

// 서버 전용 키는 이 안에서만 쓰며 브라우저로 나가지 않는다.
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Content-Type': 'application/json' };
const call = async (name: string, args: Record<string, string>): Promise<string> => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data as string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  let result: string;
  try {
    result = await signup(await req.json(), {
      check: (code, loginId) => call('signup_check', { code, new_login_id: loginId }),
      finish: (code, loginId, id) => call('signup_finish', { code, new_login_id: loginId, new_user_id: id }),
      createUser: async (email, password) => {
        const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
        if (error?.code === 'email_exists') return null;
        if (error) throw error;
        return data.user.id;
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
