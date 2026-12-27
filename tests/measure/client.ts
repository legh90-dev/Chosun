/** 화면 없이 도는 실제 게임. 브라우저와 같은 World, PlayLink, Api를 쓴다. load.mjs가 묶어서 쓴다. */
import { createZoneMap } from '../../src/data/gameMap';
import { ZONES, recommendedZone } from '../../src/data/zones';
import type { ClassId } from '../../src/data/classes';
import { itemDef } from '../../src/data/items';
import { Api } from '../../src/online/api';
import { OnlineGame } from '../../src/online/OnlineGame';
import { MemoryStorage, SaveGame } from '../../src/systems/roster';
import { World } from '../../src/systems/World';
export { strong } from '../helpers/ledger';

const FRAME = 1 / 30;
/** 게임이 저장할 것이 있는지 살피는 간격(초). GameScene과 같다 */
const PERSIST = 5;

export async function client(url: string, login: string, id: string) {
  const local = new MemoryStorage();
  const api = new Api({ url, key: 'k' }, local as unknown as Storage);
  await api.signIn(login, 'password1');
  const online = await OnlineGame.start(api, local);
  await online.open(id);
  const found = online.roster.read(id);
  if (!('data' in found)) throw new Error('기록을 읽지 못함');
  const world = new World(createZoneMap(ZONES[0].id), Math.random, online.serverNow, { classId: found.data.classId as ClassId });
  const save = new SaveGame(world, online.roster, id);
  save.load();
  online.attach(world);
  const tally = { refused: 0, lost: '' as string, deaths: 0 };
  online.onRefused = () => tally.refused++;
  online.onLost = (why) => (tally.lost = why);
  const home = recommendedZone(world.player.level).id;
  if (world.zone!.id !== home) world.travel(home);
  world.toggleAutoHunt();
  let [last, since] = [performance.now(), 0];
  const timer = setInterval(() => {
    const now = performance.now();
    for (let left = Math.min(1, (now - last) / 1000); left >= FRAME; left -= FRAME, last += FRAME * 1000, since += FRAME) {
      if (online.paused) continue;
      world.update(FRAME, { move: { x: 0, y: 0 }, attack: false, skill: false });
      if (!world.player.alive) { tally.deaths++; world.revivePlayer(); }
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
    }
    if (now - last > 1000) last = now;
    world.drainEvents();
    if (since >= PERSIST) { since = 0; save.save(); }
  }, 33);
  return {
    world, online, tally,
    kills: () => ZONES.reduce((n, z) => n + world.progress[z.id].kills, 0),
    /** 가방의 장비를 모두 팔고 물약을 산다 */
    shopping: () => {
      const picks = world.player.inventory.items.filter((s) => itemDef(s.itemId).type === 'equipment').map((s) => ({ uid: s.uid, count: s.count }));
      if (picks.length) world.shop.sellMany(picks as never, true);
      world.shop.buy(world.shop.offers('goods').fixed[0], 5);
    },
    travel: () => { const to = ZONES.find((z) => z.id !== world.zone!.id && world.canTravel(z.id) === 'ok' && z.id !== home); if (to) world.travel(world.zone!.id === home ? to.id : home); },
    stop: async () => { clearInterval(timer); save.save(); return online.roster.flush(); },
  };
}
