import type Phaser from 'phaser';
import type { ImageKey } from '../assets/manifest';
import type { UiKey } from '../assets/manifest/ui';
import { imageRef } from '../assets/textures';
import type { EquipSlot, ItemDef } from '../data/items';
import type { SkillId } from '../data/skills';
import type { NpcId } from '../data/town';

export const SKILL_ICON: Record<SkillId, UiKey> = {
  heavyShot: 'skHeavyShot', volley: 'skVolley', insight: 'skInsight', waterGuard: 'skWaterGuard',
  fullMoon: 'skFullMoon', arhat: 'skArhat', skyStep: 'skSkyStep', calmMind: 'skCalmMind', swiftHand: 'skSwiftHand', armorBreak: 'skArmorBreak',
  flash: 'skFlash', chainBlade: 'skChainBlade', crescent: 'skCrescent', muhyeong: 'skMuhyeong', ironWall: 'skIronWall', swordAura: 'skSwordAura',
};
export const SLOT_ICON: Record<EquipSlot, UiKey> = {
  weapon: 'itWeapon', quiver: 'itQuiver', helmet: 'itHelmet', armor: 'itArmor', gloves: 'itGloves', shoes: 'itShoes', necklace: 'itNecklace', ring: 'itRing',
};
/** 마을 주민이 하는 일 */
export const NPC_ICON: Record<NpcId, UiKey> = {
  board: 'mkBoard', pedlar: 'mkPedlar', smith: 'mkSmith', grocer: 'mkGrocer', keeper: 'mkKeeper', master: 'mkMaster', station: 'mkStation', inn: 'mkInn',
  clerk: 'mkBoard', herald: 'mkRank', bellman: 'mkBell', teller: 'mkTale', groom: 'mkStation', sundry: 'mkGrocer', armorer: 'mkArms', papers: 'mkPaper', porter: 'mkPedlar', broker: 'mkGuide',
  gatecaptain: 'mkGate', sentry: 'mkGuide', coffer: 'mkKeeper', ricecake: 'mkGrocer', goodwife: 'mkTale', elder: 'mkTale',
  postmaster: 'mkHorse', ferryman: 'mkBoat', ferrymaster: 'mkPaper', angler: 'mkTale', hostess: 'mkInn',
  palaceguard: 'mkGate', registrar: 'mkBoard', armyclerk: 'mkPaper', censor: 'mkTale', candidate: 'mkTale',
  recorder: 'mkRank', drillmaster: 'mkMaster', bowmaster: 'mkBow', swordmaster: 'mkArms', cadet: 'mkTale', armsmith: 'mkSmith',
};
const ITEM_ICON: Record<string, UiKey | undefined> = {
  hpPotion: 'itHpPotion', mpPotion: 'itMpPotion', hide: 'itHide', soulBead: 'itSoulBead', horn: 'itHorn', starIron: 'itStarIron',
  banditTag: 'itTag', venomSac: 'itVenomSac', fiendClaw: 'itClaw', templeShard: 'itShard', beastCore: 'itBeastCore', lordCore: 'itLordCore',
  softFur: 'itFur', feather: 'itFeather', wakoTag: 'itWakoTag', foxBead: 'itFoxBead', deathScroll: 'itDeathScroll',
  uForestBow: 'itUniqueBow', uGhostwoodBow: 'itUniqueBow', uHellBow: 'itUniqueBow',
  uForestSword: 'itUniqueSword', uGhostwoodSword: 'itUniqueSword', uHellSword: 'itUniqueSword', flameSword: 'itFlameSword', whiteTigerSword: 'itTigerSword', chiljido: 'itChiljido', taejoBow: 'itTaejoBow',
  hpPotion2: 'itHpPotion2', mpPotion2: 'itMpPotion2', resetPill: 'itFoxBead',
  flameBow: 'itFlameBow', whiteTigerBow: 'itTigerBow',
};
export function itemIcon(def: ItemDef): UiKey {
  if (def.type === 'equipment') return ITEM_ICON[def.id] ?? (def.kind === 'sword' ? 'itSword' : def.kind === 'scabbard' ? 'itScabbard' : SLOT_ICON[def.slot]);
  if (def.type === 'scroll') return 'itBossScroll';
  return def.type === 'book' ? 'itBook' : (ITEM_ICON[def.id] ?? 'itStarIron');
}

const urls = new Map<ImageKey, string>();
/** 이미 불러온 텍스처에서 그림을 잘라 HTML 메뉴에서 쓸 주소로 만든다. 파일을 다시 받지 않는다. */
export function iconUrl(scene: Phaser.Scene, key: ImageKey): string {
  let url = urls.get(key);
  if (!url) {
    const f = scene.textures.getFrame(...imageRef(scene, key));
    const canvas = document.createElement('canvas');
    canvas.width = f.realWidth;
    canvas.height = f.realHeight;
    canvas.getContext('2d')!.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, f.x, f.y, f.cutWidth, f.cutHeight);
    url = canvas.toDataURL();
    urls.set(key, url);
  }
  return url;
}
