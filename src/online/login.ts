import type Phaser from 'phaser';
import { h } from '../ui/menu/dom';
import { AuthScreen } from '../ui/AuthScreen';
import { AUTH_TEXT, cleanId } from '../ui/authRules';
import { backGuard } from '../systems/backGuard';
import './online.css';
import { Api, ApiError, type ApiConfig } from './api';
import { OnlineGame } from './OnlineGame';
import { indexedStore } from './Outbox';
import type { LostReason } from './PlayLink';

const FAIL: Record<string, string> = {
  wrong: '아이디나 비밀번호가 맞지 않습니다', busy: '시도가 너무 많습니다. 10분쯤 뒤에 다시 해 주세요', network: '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요',
  not_member: '가입이 끝나지 않은 계정입니다. 10분 뒤에 같은 아이디로 다시 가입해 주세요', suspended: '이용이 정지된 계정입니다. 게임 운영자에게 문의해 주세요', signed_out: '다시 로그인해 주세요',
  id: AUTH_TEXT.id, password: AUTH_TEXT.password, same: AUTH_TEXT.same, later: '지금은 새로 가입하는 사람이 많습니다. 한 시간쯤 뒤에 다시 해 주세요',
  limited: '서버의 이용 한도에 닿아 잠시 쉬고 있습니다. 인터넷이나 계정의 문제가 아닙니다. 나중에 다시 해 주세요',
  taken: '이미 쓰고 있는 아이디입니다. 다른 아이디를 정해 주세요', server: '서버에 문제가 생겼습니다. 잠시 뒤에 다시 해 주세요',
};
const failText = (e: unknown): string => FAIL[e instanceof ApiError ? (e.limited ? 'limited' : e.code) : 'server'] ?? FAIL.server;
const LOST: Record<LostReason, string> = {
  taken_over: '다른 기기나 창에서 이 캐릭터로 접속했습니다.', signed_out: '로그인이 끝났습니다. 다시 로그인해 주세요.', suspended: '이용이 정지된 계정입니다.',
  update: '게임이 새로워졌습니다. 진행은 저장했습니다. 다시 열면 새 버전으로 이어집니다.',
  unsettled: '연결이 끊겨 이동이 끝났는지 확인하지 못했습니다. 다시 들어오면 서버에 저장된 곳과 골드로 이어집니다.',
  missing: '이 캐릭터를 찾을 수 없습니다.', rejected: '서버가 진행 기록을 받지 않았습니다. 마지막으로 저장된 곳에서 다시 시작합니다.',
};
/** 저장이 이만큼 밀리면 알린다(ms). 잠깐 끊긴 것은 알리지 않는다 */
const WARN_AFTER = 8000;

/** 로그인 화면을 보여 주고, 로그인해 캐릭터를 불러올 때까지 기다린다. 지난 로그인이 살아 있으면 화면 없이 넘어간다. */
export async function login(game: Phaser.Game, config: ApiConfig, storage: Storage | null): Promise<OnlineGame> {
  const api = new Api(config, storage);
  let notice = '';
  if (api.signedIn) {
    try {
      return watch(game, await OnlineGame.start(api, storage, undefined, await indexedStore()));
    } catch (e) {
      if (e instanceof ApiError && e.code !== 'signed_out') notice = failText(e);
    }
  }
  return new Promise((resolve) => askLogin(api, storage, notice, (online) => resolve(watch(game, online))));
}

/** 저장이 막히면 플레이하는 사람에게 알린다. */
function watch(game: Phaser.Game, online: OnlineGame): OnlineGame {
  const parent = document.getElementById('game')!;
  const wait = h('div', {}, '서버와 연결이 끊겨 저장을 기다리고 있습니다');
  wait.id = 'online-wait';
  let timer = 0;
  online.onConnection = (state, limited = false) => {
    const why = limited ? '서버의 이용 한도에 닿아' : '서버와 연결이 끊겨';
    // 기기에 적지 못하는 브라우저에서는 남아 있다고 말하지 않는다.
    const kept = !limited ? '' : online.keeps ? '. 아직 보내지 못한 기록은 이 기기에 남아 있습니다' : '. 이 창을 닫으면 아직 보내지 못한 기록이 사라집니다';
    wait.textContent = state === 'paused' ? `${why} 사냥을 멈췄습니다${limited ? '' : '. 이어지면 저장하고 계속합니다'}${kept}` : `${why} 저장을 기다리고 있습니다${kept}`;
    if (state !== 'ok') timer ||= window.setTimeout(() => parent.append(wait), WARN_AFTER);
    else {
      clearTimeout(timer);
      timer = 0;
      wait.remove();
    }
  };
  online.onLost = (reason) => {
    game.loop.sleep();
    // 더 할 수 없으므로 뒤로가기와 새로 고침을 막지 않는다.
    backGuard().disarm();
    const box = h('div', {}, h('div', {}, h('div', {}, LOST[reason]), h('button', { id: 'reload', onClick: () => location.reload() }, '처음 화면으로')));
    box.id = 'online-lost';
    parent.append(box);
  };
  return online;
}

/** 로그인 화면이 받은 것을 서버에 확인한다. 화면은 AuthScreen이 그린다 */
function askLogin(api: Api, storage: Storage | null, notice: string, done: (online: OnlineGame) => void): void {
  const screen = new AuthScreen(document.getElementById('game')!, {
    notice,
    // 전에 보낸 초대 링크(#invite=코드)로 열면 바로 가입 화면을 보여 준다. 코드는 쓰지 않는다.
    joining: new URLSearchParams(location.hash.slice(1)).has('invite'),
    onSubmit: async ({ id: typed, password }, joining) => {
      const id = cleanId(typed);
      let joined = false;
      try {
        if (joining) {
          const result = await api.signUp(id, password);
          if (result !== 'ok') return { text: FAIL[result] ?? FAIL.server };
          // 가입은 끝났으므로, 뒤이은 로그인이 끊겨도 가입 화면으로 돌아가지 않는다.
          joined = true;
        }
        await api.signIn(id, password);
        const online = await OnlineGame.start(api, storage, undefined, await indexedStore());
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        screen.destroy();
        done(online);
        return null;
      } catch (e) {
        return { text: failText(e), toLogin: joined };
      }
    },
  });
}
