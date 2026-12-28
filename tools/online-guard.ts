/**
 * 어느 빌드가 서버에 붙어도 되는지 정한다. 어긋나면 빌드를 멈춘다. 배포가 실패해도 앞의 배포는 그대로 남는다.
 *
 *   production  온라인 빌드만, 운영 주소로만
 *   preview 등  서버 없는 빌드만
 *   내 컴퓨터    온라인 빌드는 시험 서버로. 운영 주소는 ALLOW_LIVE=1을 줄 때만
 */

/** 운영 서버의 이름. 브라우저에 이미 공개된 값이다 */
export const LIVE_REF = 'wqehwzaaadofurtjfqwy';
const LIVE_URL = `https://${LIVE_REF}.supabase.co`;
/** 서버 없는 빌드에 들어 있으면 안 되는 것 */
const TRACES = [LIVE_REF, 'supabase.co', 'supabase.in', 'sb_publishable_', 'sb_secret_', '/auth/v1', '/rest/v1', '/functions/v1', '/realtime/v1', '/storage/v1', 'eyJhbGciOi'];

export interface BuildPlan {
  mode: string;
  /** Vercel이 넣어 주는 VERCEL_ENV. 내 컴퓨터에서는 없다 */
  vercel?: string;
  /** 빌드에 들어갈 VITE_ 변수 */
  env: Record<string, string>;
  allowLive?: boolean;
}

/** 빌드해도 되면 null, 안 되면 까닭. 까닭에 주소와 키의 값은 적지 않는다 */
export function refuseBuild({ mode, vercel, env, allowLive }: BuildPlan): string | null {
  const { VITE_ONLINE_URL: url, VITE_ONLINE_KEY: key } = env;
  const secret = Object.keys(env).find((k) => /sb_secret_|service_role/.test(env[k]) || roleOf(env[k]) === 'service_role');
  if (secret) return `${secret}에 서버 전용 키가 들어 있습니다. 브라우저로 나가는 변수에는 넣을 수 없습니다`;
  if (mode === 'online') {
    if (!url || !key) return '.env.online에 VITE_ONLINE_URL과 VITE_ONLINE_KEY가 필요합니다';
    const live = url.toLowerCase().includes(LIVE_REF);
    if (vercel === 'production') {
      if (url.replace(/\/$/, '') !== LIVE_URL) return '운영 배포의 서버 주소가 운영 주소가 아닙니다';
      // 화면만 옛 모습으로 나가 서버와 어긋나지 않게 한다.
      return env.VITE_TOWN === '1' ? null : '운영 배포에는 마을이 켜져 있어야 합니다(VITE_TOWN=1)';
    }
    if (vercel) return `${vercel} 배포는 서버에 연결할 수 없습니다. npm run build:preview를 쓰세요`;
    return live && !allowLive ? '운영 서버에 붙는 빌드입니다. 확인하려고 일부러 만드는 것이면 ALLOW_LIVE=1을 주세요' : null;
  }
  if (vercel === 'production') return '운영 배포에는 온라인 빌드만 올릴 수 있습니다';
  // 서버 없는 빌드인데 접속 정보가 흘러들어 왔으면 무언가 잘못 설정된 것이다. 조용히 넘기지 않는다.
  const stray = Object.keys(env).find((k) => env[k] && (k.startsWith('VITE_ONLINE_') || TRACES.some((t) => env[k].includes(t))));
  return stray ? `서버 없는 빌드에 서버 접속 정보(${stray})가 들어왔습니다. 환경 변수를 확인해 주세요` : null;
}

function roleOf(value: string): string | null {
  try {
    return (JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

/** 만들어진 글에서 서버의 흔적을 찾는다 */
export const tracesIn = (text: string): string[] => TRACES.filter((t) => text.includes(t));
