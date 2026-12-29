import type { ItemStack } from '../../characters/Inventory';
import { equipmentStats } from '../../characters/Inventory';
import { ENHANCED_STATS, ENHANCE_ITEM, enhanceQuote, enhanceable, stackName } from '../../data/enhance';
import { EQUIP_SLOTS, itemDef } from '../../data/items';
import { forgeSound } from '../../data/sounds';
import { STAT_KEYS, STAT_LABEL } from '../../data/stats';
import { checkForge, findGear, type ForgeResult } from '../../systems/forge';
import { audio, play } from '../../systems/AudioManager';
import { h } from './dom';
import { itemCell, type TownHost } from './townHost';

const FAIL: Record<Exclude<ForgeResult, 'ok'>, string> = {
  missing: '그 장비가 이제 없습니다', changed: '장비의 단계가 바뀌었습니다. 다시 확인해 주세요', max: '더 강화할 수 없는 장비입니다', useless: '강화로 오를 능력치가 없는 장비입니다', gold: '골드가 모자랍니다', iron: '운철 조각이 모자랍니다',
};
/** 결과를 기다리는 동안 적어도 이만큼 두드린다(ms) */
const HAMMER = 1150;
const digit = (v: number): string => (Math.round(v * 10) / 10).toLocaleString();

/** 대장간. 성공했는지는 서버(혼자 하는 게임에서는 규칙)가 정하고, 여기서는 고르고 결과를 보여 준다. */
export class ForgeView {
  private uid = 0;
  private working = false;
  private last: { uid: number; tone: 'won' | 'lost' | 'unsure'; text: string } | null = null;

  constructor(private readonly host: TownHost) {}

  open(): void {
    this.last = null;
  }

  private async strike(stack: ItemStack): Promise<void> {
    if (this.working) return;
    this.working = true;
    this.last = null;
    this.host.render();
    play('forge-start');
    const { uid, enhancementLevel: from } = stack;
    const name = itemDef(stack.itemId).name;
    try {
      const [{ result, success, level }] = await Promise.all([this.host.town.forge(uid, from), new Promise((done) => setTimeout(done, HAMMER))]);
      if (result !== 'ok') this.host.say(FAIL[result]);
      else {
        this.last = success ? { uid, tone: 'won', text: `강화 성공! ${name} +${level}` } : { uid, tone: 'lost', text: `강화 실패. ${name}${from ? ` +${from}` : ''} 그대로입니다` };
        audio.stop('forge-start');
        play(forgeSound(success, level));
      }
    } catch {
      this.last = { uid, tone: 'unsure', text: '연결이 끊겨 결과를 확인하지 못했습니다. 같은 강화가 두 번 되지는 않습니다. 잠시 뒤에 장비의 단계를 확인해 주세요' };
    }
    this.working = false;
    this.host.render();
  }

  view(): HTMLElement[] {
    const { player } = this.host.world;
    const { inventory } = player;
    const worn = EQUIP_SLOTS.flatMap((s) => inventory.equipped[s] ?? []);
    const bag = inventory.items.filter((i) => itemDef(i.itemId).type === 'equipment');
    const picked = findGear(player, this.uid) ?? worn[0] ?? bag[0];
    this.uid = picked?.uid ?? 0;
    const cell = (i: ItemStack) => itemCell(this.host, `forge-${i.itemId}`, i, i === picked, () => {
      if (this.working) return;
      this.uid = i.uid;
      this.last = null;
      this.host.render();
    });
    return [h('div', { class: 'body' },
      h('div', { id: 'forge-list', class: 'list' },
        h('h3', {}, '장착 중'), worn.length ? h('div', { class: 'grid' }, ...worn.map(cell)) : h('p', { class: 'dim' }, '장착한 장비가 없습니다'),
        h('h3', {}, `가방의 장비 ${bag.length}점`), bag.length ? h('div', { class: 'grid' }, ...bag.map(cell)) : h('p', { class: 'dim' }, '가방에 장비가 없습니다')),
      h('div', { class: 'info' }, ...(picked ? this.info(picked) : [h('p', { class: 'dim' }, '강화할 장비가 없습니다. 사냥하거나 상점에서 구해 오세요.')])))];
  }

  private info(stack: ItemStack): (HTMLElement | string)[] {
    const { player } = this.host.world;
    const def = itemDef(stack.itemId);
    const quote = enhanceable(stack.itemId) ? enhanceQuote(stack) : null;
    const status = checkForge(player, stack.uid);
    const now = equipmentStats(stack);
    const next = quote ? equipmentStats({ ...stack, enhancementLevel: quote.to }) : now;
    const row = (id: string, label: string, ...value: (HTMLElement | string)[]) => h('div', { id, class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, ...value));
    const cost = (id: string, label: string, need: number, have: number, unit: string) => row(id, label, h('b', { class: have < need ? 'down' : 'up' }, `${need.toLocaleString()}${unit}`), h('small', { class: 'dim' }, ` / 가진 것 ${have.toLocaleString()}${unit}`));
    const mark = this.last?.uid === stack.uid ? this.last : null;
    return [
      ...(this.working ? [h('div', { id: 'forge-result', class: 'forged working' }, '쇠를 두드리는 중…')] : mark ? [h('div', { id: 'forge-result', class: `forged ${mark.tone}` }, mark.text)] : []),
      h('h3', { id: 'forge-name', style: 'color:var(--grade)' }, stackName(stack)),
      ...(quote ? [
        h('div', { id: 'forge-step', class: 'forge-step' }, h('span', {}, `+${stack.enhancementLevel}`), h('em', {}, '→'), h('b', {}, `+${quote.to}`), h('small', {}, `성공률 ${Math.round(quote.chance * 100)}%`)),
        ...STAT_KEYS.filter((k) => ENHANCED_STATS.has(k) && now[k]).map((k) => row(`forge-${k}`, STAT_LABEL[k], digit(now[k]!), h('span', { class: 'up' }, ` → ${digit(next[k]!)}`))),
        cost('forge-gold', '골드', quote.gold, player.gold, '냥'), cost('forge-iron', itemDef(ENHANCE_ITEM).name, quote.iron, player.inventory.countOf(ENHANCE_ITEM), '개'),
      ] : [h('p', { class: status === 'max' ? 'up' : 'dim' }, status === 'max' ? `끝까지 강화한 장비입니다` : FAIL.useless)]),
      h('p', { class: 'dim' }, quote ? '실패하면 골드와 운철 조각만 사라집니다. 장비는 부서지지 않고 단계도 내려가지 않습니다.' : def.description),
      h('div', { class: 'actions' }, quote && status !== 'ok' && h('p', { class: 'warn' }, status === 'iron' ? '운철 조각이 모자랍니다. 산짐승의 들판부터의 몬스터와 준보스, 보따리상에게서 얻습니다' : FAIL[status]),
        quote && h('button', { id: 'forge-go', class: 'main', disabled: this.working || status !== 'ok', onClick: () => void this.strike(stack) }, this.working ? '강화하는 중' : `+${quote.to}로 강화하기`)),
    ];
  }
}
