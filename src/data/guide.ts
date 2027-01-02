import { skillLines } from '../ui/menu/describe';
import { ATTRIBUTES, ATTRIBUTE_KEYS, POINTS_PER_LEVEL, SOFT_CAP, SPECIALTY, SPECIALTY_RATE } from './attributes';
import { HUNTING_RADII, AUTO_HUNT_DEFAULTS, RETREAT } from './autoHunt';
import { CLASSES, type ClassId, type PlayableClass } from './classes';
import { ENHANCE, ENHANCED_STATS, ENHANCE_BONUS, ENHANCE_ITEM, MAX_ENHANCE, enhanceQuote } from './enhance';
import { REACHES, TOLL } from './fares';
import { BAG_SIZE, EQUIP_SLOTS, GRADES, ITEMS, RESET_ITEM, SELL_RATE, itemDef, itemFor, slotLabel, usableBy, type EquipmentItem, type Grade } from './items';
import { MAX_LEVEL, expToNext } from './levels';
import { DROPS, GROUND_ITEM_SEC, UNIQUE_CHANCE, gearPool, scrollChance } from './loot';
import { ART_NEED, ART_OPEN, ART_STAGES, ARTS, artUsesAt } from './mastery';
import { MONSTERS, type MonsterType } from './monsters';
import { HERO_CHANCE, LEGEND_CHANCE, pedlarGear } from './pedlar';
import { PLAYER } from './player';
import { POTION_BELOW, POTION_COOLDOWN } from './potions';
import { RANDOM_GOODS, SHOP_GRADES, fixedGoods, randomPool } from './shop';
import { DISCIPLINES, MASTERY_LEVELS, PRACTICE_LABEL, SKILLS, SKILL_SLOTS, SKILL_TYPE_LABEL, skillsOf, type SkillId } from './skills';
import { STAT_KEYS, STAT_LABEL, formatStat } from './stats';
import { AREAS } from './worldMap';
import { ZONES, TOO_EASY_GAP, EASY_EXP } from './zones';
import { STEP_TEXT, stepsFor } from '../systems/firstSteps';

/**
 * 게임 가이드의 내용. 수치는 모두 게임이 쓰는 자료에서 읽어 오므로 규칙을 고치면 설명도 함께 바뀐다.
 * 글로만 적은 규칙은 tests/unit/guide.test.ts가 코드와 맞는지 확인한다.
 * 얻을 수 없는 장비, 열리지 않은 무공의 단계, 관리자와 시험 계정에만 있는 것은 적지 않는다.
 */
export type Cell = string | { text: string; color?: string; icon?: GuideIcon };
/** 게임의 그림을 그대로 쓴다. item과 skill은 그 그림, scene은 팔도 지도의 풍경 */
export type GuideIcon = { item: string } | { skill: SkillId } | { ui: string };
export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'steps'; items: string[] }
  | { kind: 'table'; head: string[]; rows: Cell[][] }
  /** tip은 알아 두면 좋은 것, care는 잃을 수 있는 것 */
  | { kind: 'tip' | 'care'; text: string }
  | { kind: 'picture'; scene: string; alt: string }
  /** 첫걸음 안내를 켜는 단추 */
  | { kind: 'steps-on'; label: string };
export interface Article { id: string; title: string; icon?: GuideIcon; blocks: Block[]; /** 본문에 없어도 찾아지는 말 */ also?: string }
export interface Category { id: CategoryId; name: string; icon: GuideIcon; about: string; articles: Article[] }
export type CategoryId = 'start' | 'battle' | 'gear' | 'forge' | 'grade' | 'art' | 'goods' | 'map' | 'word';
export interface GuideFor {
  classId: ClassId;
  /** 마을, 대장간, 팔도 지도가 있는 빌드인지 */
  town: boolean;
  /** 온라인 계정으로 하는지. 공유 창고와 랭킹은 온라인에만 있다 */
  online: boolean;
}

const won = (n: number): string => `${n.toLocaleString()}냥`;
const count = (n: number): string => n.toLocaleString();
/** 0.0002 → 0.02%. 뒤의 0은 적지 않는다 */
export const percent = (v: number): string => `${Number((v * 100).toFixed(3))}%`;
const range = (list: readonly number[], show: (n: number) => string): string => {
  const [low, high] = [Math.min(...list), Math.max(...list)];
  return low === high ? show(low) : `${show(low)}~${show(high)}`;
};
const text = (t: string): Block => ({ kind: 'text', text: t });
const list = (...items: string[]): Block => ({ kind: 'list', items });
const steps = (...items: string[]): Block => ({ kind: 'steps', items });
const tip = (t: string): Block => ({ kind: 'tip', text: t });
const care = (t: string): Block => ({ kind: 'care', text: t });
const table = (head: string[], rows: Cell[][]): Block => ({ kind: 'table', head, rows });

const PLAYABLE = Object.values(CLASSES).filter((c): c is PlayableClass => c.playable);
const RANKS = { normal: '일반 몬스터', midboss: '준보스', boss: '보스' } as const;
/** 등급마다 그 등급의 장비를 떨어뜨리는 몬스터의 확률. 고유 장비는 따로 센다 */
export function gradeChances(grade: Grade): { rank: keyof typeof RANKS; chances: number[] }[] {
  const all = (Object.keys(RANKS) as (keyof typeof RANKS)[]).map((rank) => ({
    rank, chances: ZONES.flatMap((z) => [...z.monsters.map((m) => m.type), z.midBoss.type, z.lord.type]).filter((t) => MONSTERS[t].rank === rank).map((t) => DROPS[t].gear[grade] ?? 0).filter((c) => c > 0),
  }));
  return all.filter((r) => r.chances.length > 0);
}
const TYPES: MonsterType[] = ZONES.flatMap((z) => [...z.monsters.map((m) => m.type), z.midBoss.type, z.lord.type]);

/** 지금 게임에서 실제로 얻을 수 있는 아이템. 사냥, 상점, 보따리상에서 나오는 것만 담는다 */
export function obtainable(classId: ClassId, town = true): ReadonlySet<string> {
  const out = new Set<string>();
  for (const type of TYPES) {
    for (const { item, chance } of DROPS[type].items) if (chance > 0) out.add(itemFor(item, classId));
    for (const grade of Object.keys(DROPS[type].gear) as Grade[]) for (const i of gearPool(type, grade)) out.add(itemFor(i.id, classId));
  }
  for (const tab of ['equipment', 'book', 'goods'] as const) {
    for (const id of fixedGoods(tab, classId)) out.add(id);
    for (const { item } of randomPool(tab, classId)) out.add(item);
  }
  if (town) for (const grade of ['rare', 'hero', 'legend'] as const) for (const i of pedlarGear(grade, 1, MAX_LEVEL)) if (usableBy(i, classId)) out.add(i.id);
  return out;
}

const gearOf = (classId: ClassId, grade: Grade, have: ReadonlySet<string>): EquipmentItem[] =>
  [...ITEMS.values()].filter((i): i is EquipmentItem => i.type === 'equipment' && i.grade === grade && usableBy(i, classId) && have.has(i.id));
const statText = (i: EquipmentItem): string => STAT_KEYS.filter((k) => i.stats[k]).map((k) => `${STAT_LABEL[k]} +${formatStat(k, i.stats[k]!)}`).join(', ');
const named = (i: EquipmentItem): Cell => ({ text: i.name, color: GRADES[i.grade].color, icon: { item: i.id } });

function start({ classId, town, online }: GuideFor): Category {
  const cls = (c: PlayableClass): Article => {
    const s = c.stats(1);
    const far = c.attack.kind === 'shot';
    return {
      id: `class-${c.id}`, title: `${c.name}${c.id === classId ? ' (지금 직업)' : ''}`, icon: { ui: c.look.attackIcon }, also: '직업 특징',
      blocks: [
        text(c.description),
        table(['항목', '내용'], [
          ['기본 공격', far ? `멀리서 쏜다. 사거리 ${c.attack.kind === 'shot' ? c.attack.range : 0}칸` : `앞의 적을 벤다. 닿는 거리 ${c.attack.kind === 'slash' ? c.attack.reach : 0}칸, 이어 베면 세 번째가 더 세다`],
          ['직업 기술', `${c.basicSkill.name}: 공격력의 ${Math.round(c.basicSkill.damageRate * 100)}%, MP ${c.basicSkill.mpCost}, 재사용 ${c.basicSkill.cooldown}초`],
          ['쓰는 장비', `${c.slotLabel.weapon}, ${c.slotLabel.quiver}`],
          ['효율이 높은 스텟', `${ATTRIBUTES[SPECIALTY[c.id]].name} (${SPECIALTY_RATE}배)`],
          ['1레벨 능력치', `HP ${s.maxHp}, MP ${s.maxMp}, 공격력 ${s.attack}, 방어력 ${s.defense}`],
          ['처음 받는 것', c.starter.items.map(([id, n]) => `${itemDef(id).name}${n > 1 ? ` ${n}개` : ''}`).join(', ')],
        ]),
      ],
    };
  };
  return {
    id: 'start', name: '게임 시작', icon: { ui: 'uiMenuCharacter' }, about: '계정과 캐릭터, 조작, 능력치',
    articles: [
      {
        id: 'first-steps', title: '첫걸음 안내', icon: { ui: 'uiMenuGuide' }, also: '튜토리얼 초보 처음 도움말',
        blocks: [
          text('새 캐릭터를 만들면 화면 왼쪽에 쪽지가 떠서 처음 해 볼 일을 하나씩 알려 준다. 그 일을 하면 다음으로 넘어간다.'),
          steps(...stepsFor(town).map((s) => `${STEP_TEXT[s].title}: ${STEP_TEXT[s].text}`)),
          tip('넘기기는 그 일만 건너뛰고, 그만 보기는 쪽지를 끈다. 마쳐도 받는 보상은 없다. 어디까지 했는지는 이 기기에만 적힌다.'),
          { kind: 'steps-on', label: '처음부터 켜기' },
        ],
      },
      {
        id: 'account', title: '계정과 캐릭터 만들기', also: online ? '회원가입 로그인 아이디 비밀번호 이름' : '이름 저장',
        blocks: [
          ...(online ? [steps('첫 화면에서 회원가입을 누르고 아이디와 비밀번호를 정한 뒤 가입하기를 누른다. 아이디는 영문 소문자, 숫자, 밑줄로 4~16자, 비밀번호는 8자 이상이다.', '캐릭터 화면에서 캐릭터 생성을 누른다.', '직업을 고르고 이름을 적은 뒤 만들기를 누른다. 이름은 한글, 영문, 숫자로 2~10자이며 이미 쓰는 이름은 쓸 수 없다.', '게임 시작을 누르면 마을에서 시작한다.')]
            : [steps('캐릭터 화면에서 캐릭터 생성을 누른다.', '직업을 고르고 이름을 적은 뒤 만들기를 누른다. 이름은 한글, 영문, 숫자로 2~10자다.', `게임 시작을 누르면 ${town ? '마을' : '첫 사냥터'}에서 시작한다.`), care('지금은 이 기기에만 저장되는 판이다. 브라우저의 자료를 지우면 캐릭터도 사라진다.')]),
          text('한 계정에 캐릭터를 5명까지 둔다. 성장과 가방은 캐릭터마다 따로다.'),
          ...(online ? [tip('다른 기기에서 같은 캐릭터로 들어가면 먼저 하던 기기의 게임은 끝난다. 진행은 서버에 저장되어 이어진다.')] : []),
        ],
      },
      ...[...PLAYABLE].sort((a, b) => Number(b.id === classId) - Number(a.id === classId)).map(cls),
      {
        id: 'controls', title: '기본 조작', icon: { ui: 'uiKnob' }, also: '단축키 키보드 터치 조이스틱 이동',
        blocks: [
          table(['하는 일', '터치', '키보드'], [
            ['이동', '왼쪽 아래 조이스틱', 'WASD, 방향키'], ['공격, 대화', '오른쪽 아래 큰 단추', 'Space, J'], ['직업 기술', '공격 단추 옆', 'K, 1'],
            ['무공 세 칸', '공격 단추 둘레', '2, 3, 4'], ['자동사냥', '사냥 ON/OFF 단추', 'Q'], ['HP, MP 물약', '물약 단추', 'F, G'],
            ['캐릭터, 무공, 인벤토리, 상점, 사냥터', '메뉴 단추', 'C, T, I, P, M'], ...(town ? [['마을 지도, 팔도 지도', '미니맵', 'N, B']] : []), ['게임 가이드', '가이드 단추', 'H'], ['창 닫기', '✕, 뒤로가기', 'Esc'],
          ]),
          tip('휴대폰에서는 오른쪽 위의 메뉴(≡) 단추를 누르면 나머지 단추가 펼쳐진다. 단추의 크기와 투명도는 설정의 화면 탭에 있는 HUD 크기와 투명도에서 바꾼다.'),
        ],
      },
      {
        id: 'stats', title: '캐릭터 상태와 능력치', also: '공격력 방어력 치명타 회피 명중 체력 힘 민첩',
        blocks: [
          text('왼쪽 위에 HP, MP, 경험치와 레벨이 보인다. 캐릭터 창에서 자세한 능력치를 본다.'),
          table(['능력치', '뜻'], [
            [STAT_LABEL.attack, '주는 피해의 바탕'], [STAT_LABEL.defense, '받는 피해를 줄인다'], [STAT_LABEL.critChance, `치명타가 날 확률. 치명타는 기본 ${PLAYER.critRate}배의 피해를 준다`],
            [STAT_LABEL.attackSpeed, '기본 공격의 간격을 줄인다'], [STAT_LABEL.accuracy, '적의 회피를 이기고 맞힐 확률'], [STAT_LABEL.evasion, '공격을 피할 확률'], [STAT_LABEL.penetration, '적의 방어력을 무시하는 비율'],
            [STAT_LABEL.skillDamage, '무공이 주는 피해를 늘린다'], [STAT_LABEL.comboChance, `이미 맞은 적을 한 번 더 칠 확률. ${Math.round(PLAYER.comboRate * 100)}%의 피해를 준다`], [STAT_LABEL.resist, '중독, 둔화, 저주를 견딘다'],
          ]),
        ],
      },
      {
        id: 'attributes', title: '스텟 투자', also: '스탯 포인트 초기화 환골탈태단 추천 배분',
        blocks: [
          text(`레벨이 오를 때마다 스텟 포인트를 ${POINTS_PER_LEVEL} 받는다. 캐릭터 창의 스텟 투자에서 나누어 쓴다. 어디에 쓸지 모르겠으면 추천 배분을 누른다.`),
          table(['스텟', '오르는 것'], ATTRIBUTE_KEYS.map((k) => [ATTRIBUTES[k].name, ATTRIBUTES[k].note])),
          text('한 스텟에 많이 쓸수록 효율이 낮아진다.'),
          table(['투자한 포인트', '효율'], SOFT_CAP.map(({ upTo, percent: p }, i) => [upTo === Infinity ? `${SOFT_CAP[i - 1].upTo} 넘게` : `${(SOFT_CAP[i - 1]?.upTo ?? 0) + 1}~${upTo}`, `${p}%`])),
          tip(`${itemDef(RESET_ITEM).name}을 쓰면 투자한 포인트를 모두 돌려받는다. 잡화 상점에서 ${won(itemDef(RESET_ITEM).price)}에 판다.`),
        ],
      },
    ],
  };
}

function battle({ classId, town, online }: GuideFor): Category {
  const c = CLASSES[classId] as PlayableClass;
  return {
    id: 'battle', name: '전투와 사냥', icon: { ui: c.look.attackIcon }, about: '사냥, 자동사냥, 경험치, 몬스터와 전리품',
    articles: [
      {
        id: 'hunt', title: '사냥하기', icon: { ui: c.look.attackIcon }, also: '공격 수동 스킬 죽음 사망 부활',
        blocks: [
          steps('사냥터로 간다.', '몬스터에게 다가가 공격 단추를 누르고 있는다. 가까운 적을 저절로 노린다.', 'MP가 있을 때 직업 기술과 무공을 섞어 쓴다.', '떨어진 골드와 아이템은 가까이 가면 저절로 줍는다.'),
          text(`마지막으로 맞은 뒤 ${PLAYER.outOfCombatDelay}초가 지나면 HP가 빠르게 차오른다.`),
          tip('쓰러져도 경험치와 골드, 장비를 잃지 않는다. 그 사냥터의 입구에서 다시 일어선다.'),
        ],
      },
      {
        id: 'auto', title: '자동사냥', icon: { ui: 'uiAutoOn' }, also: '오토 범위 기준점 방치',
        blocks: [
          text('사냥 단추를 켜면 켠 자리를 기준으로 가까운 몬스터를 찾아 싸운다. 무공 창에서 자동 사용을 켠 무공도 알맞은 때에 쓴다.'),
          table(['설정', '내용'], [
            ['사냥 범위', `${HUNTING_RADII.join(', ')}칸 가운데 고른다. 처음에는 ${AUTO_HUNT_DEFAULTS.huntingRadius}칸`], ['복귀', '범위를 벗어나면 기준점으로 돌아간다'],
            ['보스 먼저', '준보스가 나타나면 먼저 공격한다'], ['위험하면 물러나기', `보스와 싸우다 HP가 ${percent(RETREAT.below)} 아래로 내려가면 물러났다가 ${percent(RETREAT.until)}까지 차면 돌아온다`],
          ]),
          tip('마을에서는 켜지지 않는다. 사냥터를 옮기면 도착한 자리가 새 기준점이 된다.'),
          care('게임을 닫으면 사냥도 멈춘다.'),
        ],
      },
      {
        id: 'potion', title: '물약과 자동 물약', icon: { item: 'hpPotion' }, also: '포션 회복',
        blocks: [
          table(['물약', '효과', '필요 레벨', '값'], [...ITEMS.values()].flatMap((i) => (i.type === 'consumable' && i.restore ? [[{ text: i.name, icon: { item: i.id } }, `최대 ${i.restore.stat.toUpperCase()}의 ${percent(i.restore.rate)}`, `${i.level}`, won(i.price)] as Cell[]] : []))),
          text(`물약 단추를 켜 두면 HP는 ${percent(POTION_BELOW.hp)}, MP는 ${percent(POTION_BELOW.mp)} 이하일 때 저절로 마신다. 같은 종류는 ${POTION_COOLDOWN}초에 한 번 마신다. 처음에는 꺼져 있다.`),
        ],
      },
      {
        id: 'exp', title: '경험치와 레벨', also: '레벨업 만렙 최고 레벨',
        blocks: [
          text(`몬스터를 잡으면 경험치를 얻는다. 최고 레벨은 ${count(MAX_LEVEL)}이다. 레벨이 오르면 HP와 MP가 모두 차고 스텟 포인트를 ${POINTS_PER_LEVEL} 받는다.`),
          table(['레벨', '다음 레벨까지'], [1, 50, 100, 300, 500, 800, MAX_LEVEL - 1].map((l) => [`${l}`, count(expToNext(l))])),
          tip(`권장 레벨의 끝보다 ${TOO_EASY_GAP}레벨 넘게 높은 사냥터에서는 경험치가 ${percent(EASY_EXP)} 이하로 준다. 레벨에 맞는 곳으로 옮기는 편이 빠르다.`),
        ],
      },
      {
        id: 'monster', title: '몬스터의 종류', icon: { ui: 'mapBoss' }, also: '준보스 보스 소환 주문서 출현',
        blocks: [
          table(['종류', '나타나는 방법'], [
            ['일반', '늘 나타난다. 잡으면 잠시 뒤 다시 나온다'],
            ['준보스', `일반 몬스터를 ${range(ZONES.map((z) => z.midBoss.minKills), String)}마리 이상 잡은 뒤로 한 마리마다 ${range(ZONES.map((z) => z.midBoss.chance), percent)}의 확률로 나타난다`],
            ['보스', `같은 사냥터에서 준보스를 ${range(ZONES.map((z) => z.lord.midBossKills), String)}번 잡으면 다음 준보스 대신 나타난다. 보스소환주문서로도 부른다`],
          ]),
          text(`보스소환주문서는 준보스가 ${range(ZONES.map(scrollChance), percent)}의 확률로 떨어뜨린다. 적힌 사냥터에서만 쓸 수 있고 한 장에 한 번이다.`),
          text('레벨과 장비가 많이 모자라면 준보스와 보스가 나타나지 않는다. 두 번 쓰러지면 스스로 떠난다.'),
          care('준보스나 보스와 싸우다 다른 사냥터로 떠나면 그 몬스터는 사라진다.'),
        ],
      },
      {
        id: 'loot', title: '전리품', icon: { item: 'hide' }, also: '드롭 확률 줍기 재료',
        blocks: [
          text('몬스터는 경험치와 골드, 재료, 물약, 장비, 비법서를 떨어뜨린다. 사냥터마다 나오는 것이 다르며 사냥터 창에서 볼 수 있다.'),
          table(['장비 등급', ...Object.values(RANKS)], (Object.keys(GRADES) as Grade[]).flatMap((g) => {
            const found = gradeChances(g);
            return found.length ? [[{ text: GRADES[g].name, color: GRADES[g].color }, ...(Object.keys(RANKS) as (keyof typeof RANKS)[]).map((r) => { const hit = found.find((f) => f.rank === r); return hit ? range(hit.chances, percent) : '-'; })]] : [];
          })),
          text(`유니크는 이 표와 따로, 사냥터의 보스가 저마다 정해진 것 하나를 ${percent(UNIQUE_CHANCE)}의 확률로 떨어뜨린다.`),
          care(`가방이 가득 차면 줍지 못하고, 바닥의 아이템은 ${GROUND_ITEM_SEC}초 뒤에 사라진다.`),
        ],
      },
      ...(town ? [{
        id: 'town-hunt', title: '마을에서 할 수 있는 일', icon: { ui: 'mkInn' }, also: '청운마을 여관 대장간 창고지기 보따리상 게시판 한양',
        blocks: [
          text('마을에는 몬스터가 없다. 주민에게 다가가 대화 단추를 누르면 일을 맡긴다.'),
          table(['주민', '하는 일'], [['대장간', '장비 강화'], ['잡화상', '물약 사기, 물건 팔기'], ['창고지기', '계정 공유 창고'], ['무공 사범', '비법서 사기, 숙련도 보기'], ['보따리상', '여섯 시간마다 바뀌는 귀한 물건'], ['역참 관리인', '비용 없이 사냥터로 이동'], ['여관', 'HP와 MP 회복'], ['마을 게시판', online ? '공지와 글, 랭킹, 아이템 매매' : '공지와 글, 랭킹']]),
          tip('미니맵을 누르면 마을 지도가 열린다. 주민을 고르면 그 앞까지 저절로 걸어간다.'),
        ],
      } satisfies Article] : []),
    ],
  };
}

const SLOT_ROLE: Record<EquipmentItem['slot'], string> = {
  weapon: '공격력, 치명타', quiver: '공격력, 명중률, 공격속도', helmet: '방어력, 최대 HP', armor: '방어력, 최대 HP', gloves: '공격속도, 치명타, 방어력', shoes: '이동속도, 회피율, 방어력', necklace: '최대 MP, MP 회복, 공격력', ring: '치명타, 공격력, 관통력',
};
const KIND: Record<EquipmentItem['slot'], string> = { weapon: '무기', quiver: '보조 무기', helmet: '방어구', armor: '방어구', gloves: '방어구', shoes: '방어구', necklace: '장신구', ring: '장신구' };

function gear({ classId }: GuideFor): Category {
  const weapons = (c: PlayableClass) => gearOf(c.id, 'common', obtainable(c.id)).filter((i) => i.slot === 'weapon')[0];
  return {
    id: 'gear', name: '장비', icon: { item: 'armor3' }, about: '무기, 방어구, 장신구와 착용',
    articles: [
      {
        id: 'slots', title: '장비 칸 여덟 가지', icon: { item: 'armor3' }, also: '무기 방어구 장신구 활 검 화살통 칼집 투구 갑옷 장갑 신발 목걸이 반지',
        blocks: [
          table(['종류', '칸', '주로 오르는 능력치'], EQUIP_SLOTS.map((s) => [KIND[s], slotLabel(s, classId), SLOT_ROLE[s]])),
          table(['직업', '무기', '예'], PLAYABLE.map((c) => [c.name, `${c.slotLabel.weapon}, ${c.slotLabel.quiver}`, named(weapons(c))])),
          text('방어구와 장신구는 두 직업이 함께 쓴다. 무기와 보조 무기는 직업에 맞는 것만 착용한다.'),
        ],
      },
      {
        id: 'wear', title: '착용하고 벗기', also: '장착 해제 비교 전투력 레벨 제한',
        blocks: [
          steps('인벤토리의 장비 탭에서 장비를 누른다. 지금 낀 것과의 차이가 초록과 빨강으로 보인다.', '장착을 누르면 바꿔 낀다. 벗은 장비는 가방으로 간다.', '캐릭터 창에서 칸을 누르고 해제를 누르면 벗는다.'),
          text('필요 레벨이 모자라면 착용할 수 없지만, 미리 사거나 가방에 넣어 두는 것은 된다.'),
          tip('희귀 이상의 무기는 손에 든 모습도 바뀐다.'),
        ],
      },
      {
        id: 'effect', title: '특수 효과가 있는 무기', icon: { item: itemFor('flameBow', classId) }, also: '화염 폭발 범의 송곳니 폭염 백호',
        blocks: [
          table(['무기', '얻는 곳'], ['flameBow', 'whiteTigerBow'].map((id) => {
            const from = ZONES.flatMap((z) => [z.midBoss.type, z.lord.type]).filter((t) => DROPS[t].items.some((d) => d.item === id)).map((t) => `${MONSTERS[t].name} ${percent(DROPS[t].items.find((d) => d.item === id)!.chance)}`);
            return [named(itemDef(itemFor(id, classId)) as EquipmentItem), from.join(', ')];
          })),
          text('특수 효과는 기본 공격이 맞았을 때만 일어난다. 아이템 설명에서 내용을 볼 수 있다.'),
        ],
      },
      {
        id: 'keep-gear', title: '장비 관리', also: '정리 잠금 판매 버리기',
        blocks: [list('인벤토리의 정렬을 누르면 종류와 등급 순서로 모인다.', '희귀 이상, 강화한 장비, 비법서는 여러 개를 한꺼번에 팔 때 따로 허락해야 고를 수 있다.', '착용한 장비는 팔거나 창고에 넣을 수 없다.')],
      },
    ],
  };
}

function forging({ classId }: GuideFor): Category {
  const iron = itemDef(ENHANCE_ITEM).name;
  const sample = ['rare', 'hero'].map((g) => gearOf(classId, g as Grade, obtainable(classId)).find((i) => i.slot === 'weapon' && !i.unique)!);
  const first = ENHANCE.findIndex((s) => s.breaks) + 1;
  return {
    id: 'forge', name: '강화', icon: { item: ENHANCE_ITEM }, about: '방법, 확률, 비용과 부서짐',
    articles: [
      {
        id: 'forge-how', title: '강화하는 방법', icon: { ui: 'mkSmith' }, also: '대장간 대장장이 재료 운철 조각',
        blocks: [
          steps('마을의 대장간으로 간다.', '장비 강화하기를 누르고 장비를 고른다.', '성공 확률, 드는 골드와 재료를 확인하고 강화한다.'),
          text(`재료는 ${iron}이다. 사냥으로 얻고, 상점의 귀한 상품과 보따리상에게도 나온다.`),
          text(`강화하면 ${[...ENHANCED_STATS].map((k) => STAT_LABEL[k]).join(', ')}이 오른다. 치명타나 공격속도 같은 확률과 속도는 오르지 않는다.`),
        ],
      },
      {
        id: 'forge-rate', title: '강화 확률과 비용', icon: { item: ENHANCE_ITEM }, also: '단계별 성공률 실패 파괴 상한 골드',
        blocks: [
          table(['단계', '성공', '실패하면', '오르는 능력치(합)'], ENHANCE.map((s, i) => [`+${i + 1}`, percent(s.chance), s.breaks ? { text: '장비가 부서져 사라짐', color: '#ff9d7a' } : '실패하지 않음', `+${percent(ENHANCE_BONUS[i + 1])}`])),
          care(`+${first}부터는 실패하면 장비가 부서져 사라지고 되돌릴 수 없다. 골드와 ${iron}은 성공하든 실패하든 쓴다.`),
          text('비용은 장비의 값과 레벨이 높을수록 많이 든다. 예를 들면 이렇다.'),
          table(['장비', ...['+1', `+${first}`, `+${MAX_ENHANCE}`]], sample.map((i) => [named(i), ...[0, first - 1, MAX_ENHANCE - 1].map((level) => { const q = enhanceQuote({ itemId: i.id, enhancementLevel: level })!; return `${won(q.gold)}, ${iron} ${q.iron}`; })])),
        ],
      },
      {
        id: 'forge-limit', title: `강화의 끝은 +${MAX_ENHANCE}`, also: '최대 고강화 +8 +9 +10 예외',
        blocks: [
          text(`새로 강화할 수 있는 끝은 +${MAX_ENHANCE}이다.`),
          text(`전에 만든 +${MAX_ENHANCE + 1} 이상의 장비는 단계와 능력치 그대로 쓸 수 있다. 다만 더 올릴 수는 없다.`),
          table(['전에 만든 단계', '능력치(합)'], ENHANCE_BONUS.flatMap((b, i) => (i > MAX_ENHANCE ? [[`+${i}`, `+${percent(b)}`]] : []))),
        ],
      },
    ],
  };
}

const GRADE_ABOUT: Record<Grade, string> = {
  common: '처음 만나는 장비. 상점에서 언제나 살 수 있다.', uncommon: '일반보다 조금 낫다. 사냥으로 흔하게 얻는다.', rare: '상점에서 살 수 있는 가장 높은 등급이다. 무기를 들면 모습이 바뀐다.',
  hero: '여기서부터는 장비 상점에서 팔지 않는다. 준보스와 보스가 잘 떨어뜨린다.', legend: '몬스터 가운데서는 준보스와 보스만 떨어뜨린다.', unique: '사냥터의 보스마다 정해진 것이 하나씩 있다. 여러 능력치가 함께 붙는다.', mythic: '가장 높은 등급이다. 높은 사냥터의 보스만 드물게 떨어뜨린다.',
};
/** 같은 사냥터 단계의 무기로 견준 등급의 차이. 유니크는 저마다 달라 표에 넣지 않는다 */
const LADDER: readonly Grade[] = ['common', 'uncommon', 'rare', 'hero', 'legend', 'mythic'];

function grades({ classId, town }: GuideFor): Category {
  const have = obtainable(classId, town);
  const order = Object.keys(GRADES) as Grade[];
  const source = (g: Grade): string[] => {
    const out = gradeChances(g).map(({ rank, chances }) => `${RANKS[rank]}: ${range(chances, percent)}`);
    const owned = TYPES.flatMap((t) => DROPS[t].items.filter(({ item }) => { const d = itemDef(item); return d.type === 'equipment' && d.grade === g; }).map(({ item, chance }) => `${MONSTERS[t].name}: ${itemDef(itemFor(item, classId)).name} ${percent(chance)}`));
    const always = fixedGoods('equipment', classId).map(itemDef).filter((i) => i.grade === g);
    if (g === 'common') out.push('장비 상점: 언제나');
    else if (always.length) out.push(`장비 상점에서 언제나 파는 것: ${always.map((i) => `${i.name}(${won(i.price)})`).join(', ')}`);
    if (g !== 'common' && SHOP_GRADES.includes(g)) out.push('장비 상점: 30분마다 바뀌는 귀한 상품');
    if (town && g === 'rare') out.push('보따리상: 입고 때마다 세 점');
    if (town && g === 'hero') out.push(`보따리상: 입고 때마다 ${percent(HERO_CHANCE)}의 확률로 한 점`);
    if (town && g === 'legend') out.push(`보따리상: 입고 때마다 ${percent(LEGEND_CHANCE)}의 확률로 한 점`);
    return [...out, ...owned];
  };
  const tier = (g: Grade): EquipmentItem | undefined => gearOf(classId, g, new Set(ITEMS.keys())).find((i) => i.slot === 'weapon' && i.id.startsWith('t4_'));
  return {
    id: 'grade', name: '장비 등급', icon: { item: itemFor('bow5', classId) }, about: `${order.length}가지 등급과 얻는 방법`,
    articles: [
      {
        id: 'grade-all', title: '등급 한눈에 보기', also: '순서 색 차이',
        blocks: [
          text(`낮은 것부터 ${order.map((g) => GRADES[g].name).join(' < ')} 순서다. 이름의 색으로 알아본다.`),
          text('같은 단계의 무기로 견주면 이만큼 차이가 난다.'),
          table(['등급', '무기', '필요 레벨', '공격력'], LADDER.flatMap((g) => { const i = tier(g); return i ? [[{ text: GRADES[g].name, color: GRADES[g].color }, i.name, `${i.level}`, `+${i.stats.attack}`]] : []; })),
        ],
      },
      ...order.map((g): Article => {
        const examples = gearOf(classId, g, have).filter((i) => !/^(longbow|longsword)/.test(i.id));
        const pick = [...new Set([examples.find((i) => i.slot === 'weapon'), examples.find((i) => i.slot !== 'weapon' && i.slot !== 'quiver'), examples.filter((i) => i.slot === 'weapon').at(-1)])].filter((i) => i !== undefined);
        return {
          id: `grade-${g}`, title: GRADES[g].name, icon: { item: pick[0].id }, also: '등급 획득 얻는 방법',
          blocks: [text(GRADE_ABOUT[g]), table(['예', '필요 레벨', '능력치'], pick.map((i) => [named(i), `${i.level}`, statText(i)])), text('얻는 방법'), list(...source(g))],
        };
      }),
    ],
  };
}

/** 무공의 효과를 숙련도 0%와 100%로 견준다 */
function effectRows(id: SkillId): Cell[][] {
  const [low, high] = [skillLines(id, 0), skillLines(id, 100)];
  const labels = [...new Set([...low, ...high].map(([l]) => l))];
  return labels.map((l) => [l, low.find(([k]) => k === l)?.[1] ?? '-', high.find(([k]) => k === l)?.[1] ?? '-']);
}

function arts({ classId }: GuideFor): Category {
  const stages = DISCIPLINES.muhyeong!;
  const open = [...ART_OPEN];
  const sure = new Set(fixedGoods('book', 'archer').concat(fixedGoods('book', 'swordsman')));
  const one = (c: PlayableClass) => (id: SkillId): Article => {
    const s = SKILLS[id];
    const book = itemDef(`book_${id}`);
    const active = s.mode === 'active';
    const drops = TYPES.filter((t) => DROPS[t].items.some((d) => itemFor(d.item, c.id) === book.id));
    return {
      id: `art-${id}`, title: `${s.skillName} (${c.name})`, icon: { skill: id }, also: `${SKILL_TYPE_LABEL[s.skillType]} 비법서`,
      blocks: [
        text(s.description),
        text([active ? '액티브' : '패시브', SKILL_TYPE_LABEL[s.skillType], `필요 레벨 ${s.unlockCondition.level}`, ...(active ? [`MP ${s.mpCost}`, `재사용 ${s.cooldown}초`] : [])].join(' · ')),
        ...(DISCIPLINES[id] ? [] : [table(['효과', '숙련도 0%', '숙련도 100%'], effectRows(id))]),
        text(`비법서: ${sure.has(book.id) ? `상점에서 언제나 ${won(book.price)}에 산다` : '상점의 귀한 상품에 가끔 나온다'}.${drops.length ? ` ${drops.slice(-3).map((t) => MONSTERS[t].name).join(', ')} 등이 떨어뜨린다.` : ''}`),
        ...(s.practice ? [text(`장착한 채 ${PRACTICE_LABEL[s.practice.trigger]} 숙련도가 오른다.`)] : []),
      ],
    };
  };
  return {
    id: 'art', name: '무공', icon: { ui: 'uiMenuSkill' }, about: '습득, 장착, 숙련도와 단계',
    articles: [
      {
        id: 'art-how', title: '익히고 장착하기', icon: { item: 'book_heavyShot' }, also: '습득 비법서 비급 스킬 슬롯 사용',
        blocks: [
          steps('비법서를 얻는다. 상점에서 사거나 사냥으로 얻는다.', '인벤토리의 무공 탭에서 비법서를 고르고 사용을 누르면 영구히 익힌다. 필요 레벨이 있다.', `무공 창에서 장착한다. 액티브와 패시브를 저마다 ${SKILL_SLOTS}칸씩 낀다.`, '액티브는 단추를 눌러 쓰고, 패시브는 끼고만 있어도 적용된다.'),
          tip('무공 창에서 자동 사용을 켜면 자동사냥이 알맞은 때에 대신 써 준다.'),
        ],
      },
      {
        id: 'art-mastery', title: '숙련도(%)', also: '초급 중급 숙련 고급 달인 대성',
        blocks: [
          text('무공은 쓸수록 숙련도가 0%에서 100%까지 오르고, 오를수록 피해와 범위, 대상의 수가 는다. 공격 무공은 적을 맞혀야 더 잘 오르고, 패시브는 장착한 채 조건을 채우면 오른다.'),
          table(['숙련도', '이름'], MASTERY_LEVELS.map((l) => [`${l.from}%부터`, l.name])),
        ],
      },
      {
        id: 'art-stage', title: `${ART_STAGES}단계 숙련`, icon: { skill: 'crescent' }, also: '필요 횟수 단계별 공격력 진화 이펙트 금빛 경지',
        blocks: [
          text(`숙련도와 따로, 무공을 쓴 횟수로 ${ART_STAGES}단계까지 오른다. 지금은 ${open.map((id) => SKILLS[id].skillName).join(', ')}에 열려 있다.`),
          table(['단계', '이 단계까지 쓴 횟수', '다음 단계까지', '피해'], Array.from({ length: ART_STAGES }, (_, i) => [`${i + 1}단계`, count(artUsesAt('flash', i)), ART_NEED[i] ? `${count(ART_NEED[i])}번` : '-', i ? `+${percent(Number((ARTS.flash!.rate[i] - 1).toFixed(4)))}` : '그대로'])),
          text('5단계에서 무공의 모습이 크게 바뀌고, 9단계부터는 금빛 경지에 들어 더 화려해진다. 닿는 거리와 대상의 수, 재사용 시간은 바뀌지 않는다.'),
          text(`${SKILLS.muhyeong.skillName}은 이 표의 피해를 더하지 않고 아래의 수련 배율을 쓴다.`),
          tip('이펙트가 눈부시면 설정의 성능 탭에서 무공 이펙트의 세기를 낮춘다.'),
        ],
      },
      {
        id: 'art-drill', title: `${SKILLS.muhyeong.skillName}의 수련`, icon: { skill: 'muhyeong' }, also: '입문 초식 정교 완성 심화 고수 절정 극의 대성 검객',
        blocks: [
          text(`${SKILLS.muhyeong.skillName}은 숙련도(%) 대신 수련한 횟수로 자란다.`),
          table(['단계', '피해', '다음까지 수련'], stages.map((s, i) => [`${i + 1}. ${s.name}`, `공격력의 ${Math.round(s.rate * 100)}%`, s.need ? count(s.need) : '-'])),
        ],
      },
      ...[...PLAYABLE].sort((a, b) => Number(b.id === classId) - Number(a.id === classId)).flatMap((c) => skillsOf(c.id).map(one(c))),
    ],
  };
}

function goods({ town, online }: GuideFor): Category {
  return {
    id: 'goods', name: '아이템과 재화', icon: { ui: 'uiMenuBag' }, about: '골드, 상점, 판매, 창고',
    articles: [
      {
        id: 'gold', title: '골드', icon: { ui: 'coin' }, also: '돈 냥 벌기 쓰는 곳',
        blocks: [
          text('골드의 단위는 냥이다. 몬스터를 잡거나 물건을 팔아서 번다. 높은 사냥터일수록 많이 나온다.'),
          table(['사냥터', '일반 몬스터의 골드'], ZONES.map((z) => [z.name, `${Math.min(...z.monsters.map((m) => MONSTERS[m.type].gold[0]))}~${Math.max(...z.monsters.map((m) => MONSTERS[m.type].gold[1]))}냥`])),
          list('물약과 장비, 비법서 사기', ...(town ? ['장비 강화', '팔도 지도에서 사냥터로 바로 이동'] : [])),
        ],
      },
      {
        id: 'shop', title: '상점', icon: { ui: 'uiMenuShop' }, also: '구매 잡화 보따리상 귀한 상품',
        blocks: [
          text(`장비, 무공비법서, 잡화를 판다. 언제나 있는 상품과, ${RANDOM_GOODS.refreshMs / 60000}분마다 바뀌는 귀한 상품이 있다. 귀한 상품은 한 번 사면 다음에 바뀔 때까지 품절이다.`),
          ...(town ? [text('마을의 보따리상은 여섯 시간마다 새 물건을 들여온다. 모두에게 같은 물건을 정해진 수만큼 팔며, 한 사람이 살 수 있는 수도 정해져 있다.')] : []),
        ],
      },
      {
        id: 'sell', title: '팔기', also: '판매 한꺼번에 선택 길게 누르기',
        blocks: [
          text(`상점의 판매 탭이나 인벤토리에서 판다. 파는 값은 기준 가격의 ${percent(SELL_RATE)}다.`),
          steps('하나만 팔 때는 상점의 판매 탭에서 아이템을 고르고 판매를 누른다.', '여러 개를 팔 때는 아이템을 길게 누르거나 여러 개 팔기를 누른다.', '팔 것을 고르고 선택 아이템 판매를 누른다.'),
          tip(`${itemDef(ENHANCE_ITEM).name}과 보스소환주문서는 팔 수 없다.`), care('판 물건은 되살 수 없다.'),
        ],
      },
      {
        id: 'bag', title: '가방', icon: { ui: 'uiMenuBag' }, also: '인벤토리 칸 수 정리',
        blocks: [text(`${BAG_SIZE}칸이다. 물약과 재료는 한 칸에 겹쳐 담기고 장비는 한 칸에 하나씩 들어간다.`)],
      },
      ...(town ? [{
        id: 'storage', title: '계정 공유 창고', icon: { ui: 'mkKeeper' }, also: '보관 캐릭터끼리 옮기기 창고지기',
        blocks: [
          text('마을의 창고지기가 100칸의 창고를 맡는다. 같은 계정의 캐릭터가 함께 쓰므로, 한 캐릭터가 넣은 장비를 다른 캐릭터가 꺼낼 수 있다.'),
          list('골드는 넣을 수 없다.', '착용한 장비는 벗은 뒤에 넣는다.', '강화 단계는 그대로 옮겨진다.'),
          ...(online ? [] : [care('공유 창고는 온라인 판에서만 쓸 수 있다. 지금 판에서는 열리지 않는다.')]),
        ],
      } satisfies Article] : []),
      ...(town && online ? [{
        id: 'market', title: '다른 이용자와 사고팔기', icon: { ui: 'mkBoard' }, also: '거래 매매 게시판 판매 구매 수령함 대금 장터',
        blocks: [
          text('마을 게시판의 아이템 매매에서 다른 이용자와 아이템을 사고판다. 수수료는 없다.'),
          steps('팔 때는 판매 글 쓰기를 누르고 가방에서 아이템을 고른 뒤 판매 가격을 적어 올린다. 올린 아이템은 가방에서 빠져 게시판에 맡겨진다.', '살 때는 글을 고르고 구매를 누른다. 골드를 내면 아이템이 바로 가방에 들어온다.', '팔리면 대금이 수령함에 들어온다. 판 사람이 접속해 있지 않아도 팔린다.'),
          list('판매를 취소하거나 글을 지우면 아이템을 돌려받는다. 가방이 가득 찼으면 수령함에 남는다.', '수령함의 대금과 아이템은 같은 계정의 어느 캐릭터로든 받을 수 있고 기한이 없다.', '판매 중인 글은 계정마다 10편까지다.', '착용한 장비와 창고의 아이템은 가방으로 옮긴 뒤에 올린다.'),
          care('산 것은 되돌릴 수 없다. 사기 전에 강화 단계와 수량, 가격을 확인한다.'),
        ],
      } satisfies Article] : []),
      {
        id: 'material', title: '재료', icon: { item: 'starIron' }, also: '가죽 정수 팔기',
        blocks: [table(['재료', '파는 값'], [...ITEMS.values()].flatMap((i) => (i.type === 'material' ? [[{ text: i.name, color: GRADES[i.grade].color, icon: { item: i.id } }, i.keep ? '팔 수 없음 (강화 재료)' : won(Math.max(1, Math.floor(i.price * SELL_RATE)))] as Cell[]] : [])))],
      },
    ],
  };
}

function maps({ classId, town }: GuideFor): Category {
  const area = (id: string) => AREAS.find((a) => a.view === 'peninsula' && a.zones.includes(id as never))!;
  return {
    id: 'map', name: '지도와 사냥터', icon: { ui: 'uiMenuZone' }, about: '사냥터 열 곳과 이동 방법',
    articles: [
      {
        id: 'zones', title: '사냥터 한눈에 보기', icon: { ui: 'uiMenuZone' }, also: '권장 레벨 지역 추천',
        blocks: [
          table(['사냥터', ...(town ? ['지역'] : []), '권장 레벨'], ZONES.map((z) => [z.name, ...(town ? [area(z.id).name] : []), `${z.level[0]}~${z.level[1]}`])),
          tip('레벨이 모자라도 들어갈 수 있지만, 몬스터가 더 아프게 때리고 내 공격은 덜 먹힌다.'),
        ],
      },
      {
        id: 'travel', title: '이동하는 방법', icon: { ui: 'mkStation' }, also: '걸어서 출구 역참 마을로 돌아가기 미니맵 월드맵',
        blocks: [
          table(['방법', '비용'], [
            ['사냥터의 끝까지 걸어가면 이웃한 사냥터로 이어진다', '없음'], ['사냥터 창에서 고른다', '골드'],
            ...(town ? [['마을의 역참이나 나루에서 떠난다', '골드'], ['사냥터에서 미니맵을 눌러 팔도 지도에서 고른다', '골드'], ['마을로 돌아간다', '없음'], ['마을에서 떠나온 사냥터로 돌아간다', '없음']] : []),
          ]),
          text('쓰러져 있을 때는 이동할 수 없다.'),
        ],
      },
      {
        id: 'ride', title: '사냥터로 바로 이동', icon: { ui: 'mkHorse' }, also: '월드맵 즉시 이동 비용 골드 부족 잠긴 지역',
        blocks: [
          steps(...(town ? ['사냥터에서 오른쪽 위의 미니맵을 누르고 지도에서 지역을 고른다. 사냥터 창에서 골라도 된다.'] : ['사냥터 창에서 사냥터를 고른다.']), '권장 레벨과 몬스터, 이동 비용을 보고 이동하기를 누른다.', '비용과 남는 골드를 확인하고 이동한다.'),
          ...(town ? [text('사냥터 창, 팔도 지도, 마을의 역참과 나루 가운데 어디서 떠나도 비용이 같다.')] : []),
          text('걸어서 이웃 사냥터로 넘어가면 비용이 없다.'),
          text(`비용은 목적지가 높은 사냥터일수록, 멀수록 비싸다. 가까운 곳(${REACHES[0].upTo}km 안)은 아래의 값이고, ${REACHES[1].upTo}km 안이면 ${REACHES[1].times}배, 그보다 멀면 ${REACHES[2].times}배다.`),
          table(['목적지', ...REACHES.map((r) => r.name)], ZONES.map((z) => [z.name, ...REACHES.map((r) => won(TOLL[z.id] * r.times))])),
          tip('골드가 모자라거나 연결이 끊겨 이동하지 못하면 골드를 쓰지 않는다. 자동사냥 중에 떠나면 도착한 곳에서 이어서 사냥한다.'),
          ...(town ? [text(`자물쇠가 걸린 곳(${AREAS.filter((a) => a.stage === 'locked').map((a) => a.name).join(', ')})은 아직 길이 열리지 않아 갈 수 없다.`)] : []),
        ],
      },
      ...ZONES.map((z): Article => {
        const a = area(z.id);
        return {
          id: `zone-${z.id}`, title: z.name, also: `${a.name} 보스 몬스터`,
          blocks: [
            ...(town ? [{ kind: 'picture', scene: a.id, alt: `${a.name}의 풍경` } satisfies Block] : []),
            text(z.description),
            table(['항목', '내용'], [
              ...(town ? [['지역', a.name]] : []), ['권장 레벨', `${z.level[0]}~${z.level[1]}`], ['주요 몬스터', z.monsters.map((m) => MONSTERS[m.type].name).join(', ')],
              ['준보스', MONSTERS[z.midBoss.type].name], ['보스', `${MONSTERS[z.lord.type].name} (레벨 ${MONSTERS[z.lord.type].level})`],
              ['보스의 유니크', DROPS[z.lord.type].items.filter((d) => itemDef(d.item).grade === 'unique').map((d) => `${itemDef(itemFor(d.item, classId)).name} ${percent(d.chance)}`).join(', ')],
            ]),
          ],
        };
      }),
    ],
  };
}

/** 용어 풀이. 본문에 나온 낱말은 글 아래에서 눌러 뜻을 본다 */
export const WORDS: readonly [word: string, meaning: string][] = [
  ['냥', '골드의 단위'], ['칸', '거리의 단위. 바닥의 타일 하나만큼'], ['준보스', '몬스터를 많이 잡으면 나타나는 강한 적. 영웅과 전설 장비를 떨어뜨린다'],
  ['보스', '준보스를 거듭 잡거나 주문서로 부르는 사냥터의 주인. 유니크 장비를 떨어뜨린다'], ['숙련도', '무공을 쓸수록 오르는 0~100%의 수치'], ['수련', '무형검을 갈고닦은 횟수. 숙련도(%)를 대신한다'],
  ['액티브', '단추를 눌러 쓰는 무공'], ['패시브', '장착만 해도 늘 적용되는 무공'], ['비법서', '펼쳐 읽으면 무공을 익히는 책'], ['운철 조각', '대장간에서 장비를 강화할 때 쓰는 재료'],
  ['기준점', '자동사냥을 켠 자리. 이 자리를 중심으로 범위 안에서 사냥한다'], ['재사용 시간', '무공을 쓴 뒤 다시 쓸 수 있을 때까지의 시간'], ['치명타', '훨씬 큰 피해를 주는 공격'], ['관통력', '적의 방어력을 무시하는 비율'],
  ['전투력', '능력치를 한 숫자로 어림한 값. 비교할 때만 쓴다'], ['권장 레벨', '그 사냥터에 알맞은 레벨. 벗어나도 들어갈 수 있다'], ['중독', '한동안 HP가 조금씩 준다'], ['둔화', '한동안 느려진다'], ['저주', '한동안 내가 주는 피해가 준다'],
];

export function buildGuide(who: GuideFor): Category[] {
  return [
    start(who), battle(who), gear(who), ...(who.town ? [forging(who)] : []), grades(who), arts(who), goods(who), maps(who),
    { id: 'word', name: '용어 풀이', icon: { ui: 'mkTale' }, about: '게임에 나오는 낱말', articles: [{ id: 'words', title: '용어 풀이', blocks: [table(['낱말', '뜻'], WORDS.filter(([w]) => who.town || w !== '운철 조각').map(([w, m]) => [w, m]))] }] },
  ];
}

const words = (b: Block): string => {
  switch (b.kind) {
    case 'table': return [...b.head, ...b.rows.flat().map((c) => (typeof c === 'string' ? c : c.text))].join(' ');
    case 'list': case 'steps': return b.items.join(' ');
    case 'picture': return b.alt;
    case 'steps-on': return b.label;
    default: return b.text;
  }
};
export const articleText = (a: Article): string => [a.title, a.also ?? '', ...a.blocks.map(words)].join(' ');
/** 이 글에 나오는 낱말 가운데 뜻을 풀어 둔 것. 어느 글에나 나오는 짧은 말은 뺀다 */
export const wordsIn = (a: Article): (readonly [string, string])[] => {
  const all = a.blocks.map(words).join(' ');
  return a.id === 'words' ? [] : WORDS.filter(([w]) => w.length > 1 && all.includes(w) && !(w === '보스' && !/(^|[^준])보스/.test(all)));
};
const plain = (s: string): string => s.toLowerCase().replace(/\s+/g, '');

export interface Found { category: Category; article: Article; /** 찾은 말이 나오는 대목 */ near: string }
/** 띄어쓰기를 가리지 않고 찾는다. 여러 낱말을 적으면 모두 들어 있는 것만, 제목에 있는 것부터 보여 준다 */
export function searchGuide(guide: readonly Category[], query: string): Found[] {
  const asked = query.trim().split(/\s+/).map(plain).filter(Boolean);
  if (!asked.length) return [];
  const out: (Found & { rank: number })[] = [];
  for (const category of guide) for (const article of category.articles) {
    const all = plain(`${category.name} ${articleText(article)}`);
    if (!asked.every((w) => all.includes(w))) continue;
    const title = plain(article.title);
    const near = article.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r.map((c) => (typeof c === 'string' ? c : c.text)).join(' · ')) : b.kind === 'list' || b.kind === 'steps' ? b.items : [words(b)])).find((t) => asked.some((w) => plain(t).includes(w))) ?? words(article.blocks[0]);
    out.push({ category, article, near, rank: title === asked.join('') ? 0 : asked.every((w) => title.includes(w)) ? 1 : asked.some((w) => title.includes(w)) ? 2 : plain(article.also ?? '').includes(asked[0]) ? 3 : 4 });
  }
  return out.sort((a, b) => a.rank - b.rank).map(({ category, article, near }) => ({ category, article, near }));
}

/** 처음 여는 창에서 한 번만 보여 주는 한 줄. article은 더 읽을 항목 */
export const FIRST_TIPS = {
  character: { text: '장비를 바꿔 끼고, 레벨이 오를 때 받은 포인트를 스텟에 투자하는 곳입니다.', article: 'attributes' },
  skill: { text: '비법서로 익힌 무공을 액티브와 패시브 칸에 장착합니다.', article: 'art-how' },
  bag: { text: '장비를 누르면 지금 낀 것과 견줄 수 있습니다. 길게 누르면 여러 개를 골라 팝니다.', article: 'wear' },
  shop: { text: '귀한 상품은 30분마다 바뀝니다. 필요 없는 물건은 판매 탭에서 팝니다.', article: 'shop' },
  zone: { text: '권장 레벨에 맞는 사냥터를 고르면 경험치를 가장 많이 얻습니다.', article: 'zones' },
  forge: { text: '+3까지는 반드시 성공합니다. +4부터는 실패하면 장비가 부서져 사라집니다.', article: 'forge-rate' },
  storage: { text: '같은 계정의 캐릭터가 함께 쓰는 창고입니다.', article: 'storage' },
  pedlar: { text: '여섯 시간마다 새 물건이 들어옵니다. 한 사람이 살 수 있는 수가 정해져 있습니다.', article: 'shop' },
  world: { text: '지역을 고르면 권장 레벨과 몬스터, 이동 비용이 보입니다.', article: 'ride' },
} as const;
export type FirstTip = keyof typeof FIRST_TIPS;
