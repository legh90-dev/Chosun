import { describe, expect, it } from 'vitest';
import { LIVE_REF, refuseBuild, tracesIn, type BuildPlan } from '../../tools/online-guard';

const live = { VITE_ONLINE_URL: `https://${LIVE_REF}.supabase.co`, VITE_ONLINE_KEY: 'sb_publishable_test', VITE_TOWN: '1' };
const dev = { VITE_ONLINE_URL: 'http://127.0.0.1:25480', VITE_ONLINE_KEY: 'test-public-key' };
const no = (plan: Partial<BuildPlan>) => refuseBuild({ mode: 'preview', env: {}, ...plan });

describe('어느 빌드가 서버에 붙어도 되는지', () => {
  it('운영 배포는 운영 주소의 온라인 빌드만 된다', () => {
    expect(no({ mode: 'online', vercel: 'production', env: live })).toBeNull();
    expect(no({ mode: 'online', vercel: 'production', env: dev })).toContain('운영 주소가 아닙니다');
    expect(no({ mode: 'online', vercel: 'production', env: { ...live, VITE_ONLINE_URL: `https://${LIVE_REF}.supabase.co.evil.test` } })).toContain('운영 주소가 아닙니다');
    expect(no({ mode: 'online', vercel: 'production', env: { ...live, VITE_TOWN: '' } })).toContain('마을이 켜져');
    expect(no({ mode: 'online', vercel: 'production' })).toContain('필요합니다');
    for (const mode of ['preview', 'town', 'production']) expect(no({ mode, vercel: 'production' })).toContain('온라인 빌드만');
  });

  it('프리뷰 배포는 어떤 서버에도 붙지 못한다', () => {
    for (const vercel of ['preview', 'development']) for (const env of [live, dev]) expect(no({ mode: 'online', vercel, env })).toContain('서버에 연결할 수 없습니다');
    expect(no({ vercel: 'preview', env: { VITE_TOWN: '1', VITE_PREVIEW: '1' } })).toBeNull();
  });

  it('서버 없는 빌드에 접속 정보가 흘러들어 오면 멈추고, 그 값은 밝히지 않는다', () => {
    for (const mode of ['preview', 'town', 'production']) for (const env of [live, dev, { VITE_ONLINE_KEY: 'x' }, { VITE_OTHER: live.VITE_ONLINE_URL }]) {
      const why = no({ mode, env: env as Record<string, string> });
      expect(why).toContain('접속 정보');
      expect(why).not.toContain(LIVE_REF);
      expect(why).not.toContain('sb_publishable_');
    }
  });

  it('내 컴퓨터에서는 시험 서버가 기본이고, 운영 주소는 일부러 허락해야 한다', () => {
    expect(no({ mode: 'online', env: dev })).toBeNull();
    expect(no({ mode: 'online', env: live })).toContain('ALLOW_LIVE');
    expect(no({ mode: 'online', env: live, allowLive: true })).toBeNull();
    expect(no({ mode: 'online', vercel: 'preview', env: live, allowLive: true })).not.toBeNull();
  });

  it('서버 전용 키는 어느 빌드에도 들어갈 수 없다', () => {
    const jwt = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.y`;
    for (const key of ['sb_secret_abc', jwt]) for (const vercel of ['production', undefined]) {
      const why = no({ mode: 'online', vercel, allowLive: true, env: { ...live, VITE_ONLINE_KEY: key } });
      expect(why).toContain('서버 전용 키');
      expect(why).not.toContain(key);
    }
  });

  it('만들어진 파일에서 서버의 흔적을 찾는다', () => {
    expect(tracesIn('fetch(u+"/rest/v1/rpc/ranking")')).toEqual(['/rest/v1']);
    expect(tracesIn(live.VITE_ONLINE_URL)).toContain(LIVE_REF);
    expect(tracesIn('가나다 https://phaser.io')).toEqual([]);
  });
});
