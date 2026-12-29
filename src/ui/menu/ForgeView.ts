import type { ItemStack } from '../../characters/Inventory';
import { equipmentStats } from '../../characters/Inventory';
import { ENHANCE, ENHANCED_STATS, ENHANCE_ITEM, MAX_ENHANCE, enhanceQuote, enhanceable, stackName } from '../../data/enhance';
import { EQUIP_SLOTS, itemDef } from '../../data/items';
import { forgeSound } from '../../data/sounds';
import { STAT_KEYS, STAT_LABEL } from '../../data/stats';
import { checkForge, findGear, type ForgeResult } from '../../systems/forge';
import { withSubject } from '../../systems/text';
import { audio, play } from '../../systems/AudioManager';
import { h } from './dom';
import { itemIcon } from '../icons';
import { itemCell, type TownHost } from './townHost';

const FAIL: Record<Exclude<ForgeResult, 'ok'>, string> = {
  missing: '그 장비가 이제 없습니다', changed: '장비의 단계가 바뀌었습니다. 다시 확인해 주세요', max: `+${MAX_ENHANCE}이 강화의 끝입니다`, useless: '강화로 오를 능력치가 없는 장비입니다', gold: '골드가 모자랍니다', iron: '운철 조각이 모자랍니다',
};
/** 결과를 기다리는 동안 적어도 이만큼 두드린다(ms) */
const HAMMER = 1150;
/** 실패가 없는 끝 단계 */
const SAFE = ENHANCE.findIndex((s) => s.breaks);
/** 강화할 수 없게 하는 것은 새 강화뿐이다. 예전에 더 높이 강화한 장비는 그대로 쓸 수 있음을 알린다 */
const atMost = (level: number): string => (level > MAX_ENHANCE ? `최대 강화 +${MAX_ENHANCE}보다 높게 강화된 장비입니다. 더 올릴 수는 없지만 능력치는 그대로이며 계속 쓸 수 있습니다.` : `최대 강화(+${MAX_ENHANCE})에 이른 장비입니다. 더 올릴 수 없습니다.`);
const digit = (v: number): string => (Math.round(v * 10) / 10).toLocaleString();

/** 대장간. 성공했는지는 서버(혼자 하는 게임에서는 규칙)가 정하고, 여기서는 고르고 결과를 보여 준다. */
export class ForgeView {
  private uid = 0;
  /** 두드리는 동안 보여 줄 장비. 답이 먼저 와도 망치질이 끝날 때까지 두드리기 전의 모습을 보인다 */
  private anvil: ItemStack | null = null;
  private last: { uid: number; tone: string; text: string } | null = null;
  /** 방금 부서진 장비. 다른 것을 고를 때까지 그 자리에 보여 준다. 이어 누르다 다른 장비까지 강화하지 않게 한다 */
  private broken: ItemStack | null = null;

  constructor(private readonly host: TownHost) {}

  open(): void {
    this.last = this.broken = null;
  }

  /** 부서질 수 있는 단계는 한 번 더 묻는다. 안전한 +3에서 이어 누르다 장비를 잃지 않게 한다 */
  private ask(stack: ItemStack): void {
    const quote = enhanceQuote(stack);
    if (!quote?.breaks) return void this.strike(stack);
    this.host.confirm(`+${quote.to} 강화`, [
      h('p', { id: 'forge-risk', class: 'warn' }, `실패하면 ${withSubject(stackName(stack))} 부서져 영영 사라집니다.`),
      h('p', {}, `성공률 ${Math.round(quote.chance * 100)}%. 골드와 운철 조각은 성공하든 실패하든 씁니다.`),
    ], '두드리기', () => void this.strike(stack));
  }

  private async strike(stack: ItemStack): Promise<void> {
    if (this.anvil) return;
    this.anvil = { ...stack };
    this.last = this.broken = null;
    this.host.render();
    play('forge-start');
    const { uid, enhancementLevel: from } = stack;
    try {
      const [{ result, success, broken, level }] = await Promise.all([this.host.town.forge(uid, from), new Promise((done) => setTimeout(done, HAMMER))]);
      if (result !== 'ok') this.host.say(FAIL[result]);
      else {
        const [was, now] = [from, level].map((enhancementLevel) => stackName({ ...stack, enhancementLevel }));
        if (broken) this.broken = { ...stack, enhancementLevel: from };
        this.last = broken ? { uid, tone: 'broken', text: `강화 실패. ${withSubject(was)} 부서졌습니다` }
          : !success ? { uid, tone: 'lost', text: `강화 실패. ${was} 그대로입니다` }
            : level >= MAX_ENHANCE ? { uid, tone: 'won great', text: `강화 대성공! ${now}` } : { uid, tone: level > SAFE ? 'won high' : 'won', text: `강화 성공! ${now}` };
        audio.stop('forge-start');
        play(forgeSound(success, level, broken));
      }
    } catch {
      this.last = { uid, tone: 'unsure', text: '연결이 끊겨 결과를 확인하지 못했습니다. 같은 강화가 두 번 되지는 않습니다. 잠시 뒤에 장비가 남아 있는지와 단계를 확인해 주세요' };
    }
    this.anvil = null;
    this.host.render();
  }

  view(): HTMLElement[] {
    const { player } = this.host.world;
    const { inventory } = player;
    const worn = EQUIP_SLOTS.flatMap((s) => inventory.equipped[s] ?? []);
    const bag = inventory.items.filter((i) => itemDef(i.itemId).type === 'equipment');
    const picked = this.broken ? undefined : this.anvil ?? findGear(player, this.uid) ?? worn[0] ?? bag[0];
    this.uid = picked?.uid ?? 0;
    const cell = (i: ItemStack) => itemCell(this.host, `forge-${i.itemId}`, i, i.uid === picked?.uid, () => {
      if (this.anvil) return;
      this.uid = i.uid;
      this.last = this.broken = null;
      this.host.render();
    });
    return [h('div', { class: 'body' },
      h('div', { id: 'forge-list', class: 'list' },
        h('h3', {}, '장착 중'), worn.length ? h('div', { class: 'grid' }, ...worn.map(cell)) : h('p', { class: 'dim' }, '장착한 장비가 없습니다'),
        h('h3', {}, `가방의 장비 ${bag.length}점`), bag.length ? h('div', { class: 'grid' }, ...bag.map(cell)) : h('p', { class: 'dim' }, '가방에 장비가 없습니다')),
      h('div', { class: 'info' }, ...(this.broken ? this.wreck(this.broken) : picked ? this.info(picked) : [h('p', { class: 'dim' }, '강화할 장비가 없습니다. 사냥하거나 상점에서 구해 오세요.')])))];
  }

  /** 부서진 장비의 자리. 두 조각으로 갈라져 떨어진다 */
  private wreck(stack: ItemStack): HTMLElement[] {
    const icon = () => this.host.img(itemIcon(itemDef(stack.itemId)));
    return [
      h('div', { id: 'forge-result', class: 'forged broken' }, this.last?.text ?? ''),
      h('div', { id: 'forge-wreck', class: 'wreck' }, h('i', {}, icon()), h('i', {}, icon()), ...Array.from({ length: 8 }, () => h('s', {}))),
      h('p', { class: 'dim' }, '장비는 사라졌고, 쓴 골드와 운철 조각은 돌아오지 않습니다. 다른 장비를 강화하려면 목록에서 고르세요.'),
    ];
  }

  private info(stack: ItemStack): (HTMLElement | string)[] {
    const { player } = this.host.world;
    const def = itemDef(stack.itemId);
    const quote = enhanceable(stack.itemId) ? enhanceQuote(stack) : null;
    const status = this.anvil ? 'ok' : checkForge(player, stack.uid);
    const now = equipmentStats(stack);
    const next = quote ? equipmentStats({ ...stack, enhancementLevel: quote.to }) : now;
    const row = (id: string, label: string, ...value: (HTMLElement | string)[]) => h('div', { id, class: 'line' }, h('span', { class: 'dim' }, label), h('span', {}, ...value));
    const cost = (id: string, label: string, need: number, have: number, unit: string) => row(id, label, h('b', { class: have < need ? 'down' : 'up' }, `${need.toLocaleString()}${unit}`), h('small', { class: 'dim' }, ` / 가진 것 ${have.toLocaleString()}${unit}`));
    const mark = this.last?.uid === stack.uid ? this.last : null;
    return [
      ...(this.anvil ? [h('div', { id: 'forge-result', class: `forged working${quote?.breaks ? ' high' : ''}` }, '쇠를 두드리는 중…')] : mark ? [h('div', { id: 'forge-result', class: `forged ${mark.tone}` }, mark.text)] : []),
      h('h3', { id: 'forge-name', style: 'color:var(--grade)' }, stackName(stack)),
      ...(quote ? [
        h('div', { id: 'forge-step', class: 'forge-step' }, h('span', {}, `+${stack.enhancementLevel}`), h('em', {}, '→'), h('b', {}, `+${quote.to}`), h('small', {}, `성공률 ${Math.round(quote.chance * 100)}%`)),
        ...STAT_KEYS.filter((k) => ENHANCED_STATS.has(k) && now[k]).map((k) => row(`forge-${k}`, STAT_LABEL[k], digit(now[k]!), h('span', { class: 'up' }, ` → ${digit(next[k]!)}`))),
        cost('forge-gold', '골드', quote.gold, player.gold, '냥'), cost('forge-iron', itemDef(ENHANCE_ITEM).name, quote.iron, player.inventory.countOf(ENHANCE_ITEM), '개'),
      ] : [status === 'max' ? h('div', { id: 'forge-max', class: 'forge-step max' }, h('b', {}, `+${stack.enhancementLevel}`), h('small', {}, '최대 강화')) : h('p', { class: 'dim' }, FAIL.useless)]),
      quote ? quote.breaks ? h('p', { id: 'forge-note', class: 'warn' }, '실패하면 장비가 부서져 사라집니다. 골드와 운철 조각도 돌아오지 않습니다.') : h('p', { id: 'forge-note', class: 'up' }, `+${SAFE}까지는 반드시 성공하며 장비가 부서지지 않습니다.`)
        : h('p', { id: 'forge-note', class: 'dim' }, status === 'max' ? atMost(stack.enhancementLevel) : def.description),
      h('div', { class: 'actions' }, quote && status !== 'ok' && h('p', { class: 'warn' }, status === 'iron' ? '운철 조각이 모자랍니다. 산짐승의 들판부터의 몬스터와 준보스, 보따리상에게서 얻습니다' : FAIL[status]),
        quote && h('button', { id: 'forge-go', class: 'main', disabled: !!this.anvil || status !== 'ok', onClick: () => this.ask(stack) }, this.anvil ? '강화하는 중' : `+${quote.to}로 강화하기`),
        status === 'max' && h('button', { id: 'forge-full', class: 'main', disabled: true }, `최대 강화 (+${MAX_ENHANCE})`)),
    ];
  }
}
