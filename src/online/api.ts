import { noteServerTime } from '../systems/perf';

/** Supabase와 주고받는 가장 얇은 층. 로그인 상태를 지키고, 실패를 짧은 낱말로 바꾼다. */
export interface ApiConfig {
  url: string;
  /** 브라우저에 공개해도 되는 키. 권한은 서버의 규칙이 정한다 */
  key: string;
}
interface Session {
  access: string;
  refresh: string;
  /** 접근 표가 끝나는 때(ms) */
  until: number;
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** code는 서버 함수가 알린 낱말이거나 network(닿지 못함), signed_out(다시 로그인해야 함), server(그 밖의 오류) */
export class ApiError extends Error {
  /**
   * broken이면 닿기는 했으나 우리 서버 함수가 처리하다 실패했다.
   * limited이면 무료 이용 한도에 닿아 서버가 잠시 막혔다(402). 다시 해 보면 되는 network의 하나이며, 알리는 글만 다르다.
   */
  constructor(readonly code: string, readonly broken = false, readonly limited = false) {
    super(code);
  }
}

/** 기록이 있는 DB와 같은 서울에서 돌게 한다. 먼 곳에서 돌면 DB를 오갈 때마다 늦어진다 */
const PLAY = '/functions/v1/play?forceFunctionRegion=ap-northeast-2';
const SESSION_KEY = 'chosun-online-session';
const TIMEOUT = 15000;
/** 끝나기 전에 미리 바꾼다 */
const EARLY = 60_000;
/** 로그인 서버는 이메일만 받는다. supabase/functions/signup/signup.ts와 같아야 한다 */
export const emailOf = (loginId: string): string => `${loginId}@players.chosun-rpg.invalid`;

export class Api {
  private session: Session | null = null;
  private refreshing: Promise<void> | null = null;

  constructor(
    private readonly config: ApiConfig,
    private readonly store: Store | null,
    private readonly now: () => number = Date.now,
  ) {
    this.session = this.stored();
  }

  get signedIn(): boolean {
    return this.session !== null;
  }

  private stored(): Session | null {
    try {
      const s = JSON.parse(this.store?.getItem(SESSION_KEY) ?? 'null') as Session | null;
      return s && typeof s.access === 'string' && typeof s.refresh === 'string' && typeof s.until === 'number' ? s : null;
    } catch {
      return null;
    }
  }

  private keep(session: Session | null): void {
    this.session = session;
    try {
      if (session) this.store?.setItem(SESSION_KEY, JSON.stringify(session));
      else this.store?.removeItem(SESSION_KEY);
    } catch {
      // 새로 고치면 다시 로그인해야 한다.
    }
  }

  private async send(path: string, init: RequestInit, token: string | null): Promise<{ status: number; body: unknown }> {
    const began = performance.now();
    const timed = path === PLAY;
    let limited = false;
    try {
      const response = await fetch(this.config.url + path, {
        ...init, signal: AbortSignal.timeout(TIMEOUT),
        headers: { apikey: this.config.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      // 한도에 닿았다는 답은 어느 요청에나 올 수 있고, 내용이 JSON이 아닐 수도 있다.
      limited = response.status === 402;
      if (limited) throw new Error('402');
      const text = await response.text();
      if (timed) noteServerTime(performance.now() - began, response.ok);
      return { status: response.status, body: text ? JSON.parse(text) : null };
    } catch {
      if (timed) noteServerTime(0, false);
      throw new ApiError('network', false, limited);
    }
  }

  private accept(body: unknown): void {
    const { access_token: access, refresh_token: refresh, expires_in: sec } = body as Record<string, unknown>;
    if (typeof access !== 'string' || typeof refresh !== 'string') throw new ApiError('server');
    this.keep({ access, refresh, until: this.now() + (Number(sec) || 3600) * 1000 });
  }

  /** 아이디나 비밀번호가 틀리면 wrong, 너무 자주 시도하면 busy */
  async signIn(loginId: string, password: string): Promise<void> {
    const { status, body } = await this.send('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: emailOf(loginId), password }) }, null);
    if (status === 429) throw new ApiError('busy');
    if (status === 400) throw new ApiError('wrong');
    if (status !== 200) throw new ApiError('server');
    this.accept(body);
  }

  async signUp(loginId: string, password: string): Promise<string> {
    const { status, body } = await this.send('/functions/v1/signup', { method: 'POST', body: JSON.stringify({ loginId, password }) }, this.config.key.startsWith('eyJ') ? this.config.key : null);
    const result = (body as { result?: unknown } | null)?.result;
    return status === 200 && typeof result === 'string' ? result : 'server';
  }

  async signOut(): Promise<void> {
    const token = this.session?.access;
    this.keep(null);
    if (token) await this.send('/auth/v1/logout?scope=local', { method: 'POST' }, token).catch(() => undefined);
  }

  private renew(): Promise<void> {
    return (this.refreshing ??= (async () => {
      // 다른 창이 이미 바꿔 놓았으면 그것을 쓴다.
      const latest = this.stored();
      if (latest && latest.access !== this.session?.access && latest.until - EARLY > this.now()) {
        this.session = latest;
        return;
      }
      const refresh = (latest ?? this.session)?.refresh;
      if (!refresh) throw new ApiError('signed_out');
      const { status, body } = await this.send('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: refresh }) }, null);
      if (status === 400 || status === 401 || status === 403) {
        this.keep(null);
        throw new ApiError('signed_out');
      }
      if (status !== 200) throw new ApiError('network');
      this.accept(body);
    })().finally(() => (this.refreshing = null)));
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    if (!this.session) throw new ApiError('signed_out');
    if (this.session.until - EARLY <= this.now() && !init.keepalive) await this.renew();
    let answer = await this.send(path, init, this.session!.access);
    if (answer.status === 401 && !init.keepalive) {
      await this.renew();
      answer = await this.send(path, init, this.session!.access);
    }
    const { status, body } = answer;
    if (status >= 200 && status < 300) return body as T;
    // 창을 떠나는 순간에는 표를 바꿀 틈이 없었을 뿐이다. 다음 요청이 바꾼다.
    if (status === 401) throw new ApiError(init.keepalive ? 'network' : 'signed_out');
    // 서버가 잠시 쉬거나 붐비는 것은 다시 시도하면 되므로 연결 문제로 본다.
    // 게임 함수를 찾지 못한 것(404)도 배포하는 사이의 일이므로 기록을 버리지 않고 기다린다.
    if (status === 429 || status >= 500 || (status === 404 && path === PLAY)) throw new ApiError('network', status === 500);
    const { code, message } = (body ?? {}) as { code?: unknown; message?: unknown };
    // P0001은 우리 함수가 일부러 알린 오류다.
    throw new ApiError(code === 'P0001' && typeof message === 'string' ? message : 'server');
  }

  /** keepalive는 창을 닫는 순간에 보내는 요청에 쓴다 */
  rpc<T>(name: string, args: object, keepalive = false): Promise<T> {
    return this.request<T>(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args), keepalive });
  }

  /** 게임 진행을 맡은 서버 함수. 답에 error가 있으면 그 낱말로 던진다 */
  async play<T>(body: object, keepalive = false): Promise<T> {
    const answer = await this.request<T & { error?: unknown }>(PLAY, { method: 'POST', body: JSON.stringify(body), keepalive });
    if (typeof answer.error === 'string') throw new ApiError(answer.error);
    return answer;
  }

  select<T>(query: string): Promise<T[]> {
    return this.request<T[]>(`/rest/v1/${query}`, { method: 'GET' });
  }
}
