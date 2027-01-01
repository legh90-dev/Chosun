import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const ui = (width: number, height: number, fn: ImageAsset['draw']): ImageAsset => ({
  width, height, draw: fn,
});

const skill = (color: string) => ui(84, 84, draw.disc(84, color));
const item = (color: string) => ui(56, 56, draw.disc(56, color));

export const UI_IMAGES = {
  uiStatus: ui(400, 116, draw.panel(400, 116)),
  uiPortrait: ui(104, 104, draw.disc(104, '#4f7048')),
  uiPortraitSword: ui(104, 104, draw.disc(104, '#46589a')),
  /** 캐릭터 선택 화면의 전신 그림 */
  uiFigureArcher: ui(200, 240, draw.disc(200, '#4f7048')), uiFigureSword: ui(200, 240, draw.disc(200, '#46589a')),
  uiAttackSword: ui(152, 152, draw.disc(152, '#9c3530')),
  uiLunge: ui(108, 108, draw.disc(108, '#b96024')),
  uiTalk: ui(152, 152, draw.disc(152, '#3a6a78')),
  uiAttack: ui(152, 152, draw.disc(152, '#9c3530')),
  uiSkill: ui(108, 108, draw.disc(108, '#b98524')),
  uiAutoOn: ui(92, 92, draw.disc(92, '#4c8a45')),
  uiAutoOff: ui(92, 92, draw.disc(92, '#33302e')),
  uiStick: ui(176, 176, draw.disc(176, 'rgba(20,18,16,.45)')),
  uiKnob: ui(80, 80, draw.disc(80, '#b08d4f')),
  uiBar: ui(560, 76, draw.panel(560, 76)),
  uiMenuCharacter: ui(68, 68, draw.disc(68, '#4d5f7c')),
  uiMenuSettings: ui(68, 68, draw.disc(68, '#5c5c5c')),
  uiMenuMore: ui(68, 68, draw.disc(68, '#5a5470')),
  uiMenuFullscreen: ui(68, 68, draw.disc(68, '#4f6b5a')),
  uiPanel: ui(460, 400, draw.panel(460, 400)),
  uiButton: ui(260, 72, draw.panel(260, 72)),
  uiMapFrame: ui(208, 122, draw.panel(208, 122)),
  uiMenuSkill: ui(68, 68, draw.disc(68, '#7c4a45')),
  uiMenuBag: ui(68, 68, draw.disc(68, '#7a6240')),
  uiMenuZone: ui(68, 68, draw.disc(68, '#5a6a3a')),
  uiBossBar: ui(520, 60, draw.panel(520, 60)),
  uiMenuRank: ui(68, 68, draw.disc(68, '#a8843a')),
  /** 펼친 책 */
  uiMenuGuide: ui(68, 68, draw.disc(68, '#3a7690')),
  uiMenuShop: ui(68, 68, draw.disc(68, '#45705f')),
  // 무공
  skHeavyShot: skill('#b3482c'), skVolley: skill('#b3842f'), skInsight: skill('#6450a4'), skWaterGuard: skill('#3581a8'),
  skFullMoon: skill('#d9c88c'), skArhat: skill('#a3702c'), skSkyStep: skill('#478a76'), skCalmMind: skill('#5d8546'), skSwiftHand: skill('#3f8f9c'), skArmorBreak: skill('#8a5a5a'), skEmpty: skill('rgba(40,36,44,.7)'),
  skFlash: skill('#b3402c'), skChainBlade: skill('#b3702f'), skCrescent: skill('#4a68a4'), skMuhyeong: skill('#3f86c4'), skIronWall: skill('#5f6a80'), skSwordAura: skill('#7048a4'),
  // 아이템
  itSword: item('#9aa6b8'), itScabbard: item('#5a3428'), itFlameSword: item('#e0672a'), itTigerSword: item('#dfe6ee'), itChiljido: item('#2f8fa0'), itTaejoBow: item('#c99a3a'), itUniqueSword: item('#3fe0d0'), itHpPotion2: item('#e8602c'), itMpPotion2: item('#7a5ae0'),
  itWeapon: item('#a9743c'), itQuiver: item('#8a5a30'), itHelmet: item('#6f7a8c'), itArmor: item('#9a3a34'),
  itGloves: item('#8f6236'), itShoes: item('#5d6f94'), itNecklace: item('#58b98a'), itRing: item('#e2ba6c'),
  itBook: item('#33507e'), itHpPotion: item('#d13b33'), itMpPotion: item('#3a78d6'),
  itHide: item('#b06f3c'), itSoulBead: item('#79b8f0'), itHorn: item('#d9c49a'), itStarIron: item('#5f6478'),
  itTag: item('#a5713d'), itVenomSac: item('#6cae34'), itClaw: item('#5a4a52'), itShard: item('#b08a3a'), itBeastCore: item('#d9552f'), itLordCore: item('#8a5ad0'),
  itFur: item('#d9c4a0'), itFeather: item('#c8b090'), itWakoTag: item('#7a2424'), itFoxBead: item('#f08ab0'), itDeathScroll: item('#2a2834'), itBossScroll: item('#c8402a'),
  itUniqueBow: item('#3fe0d0'),
  /** 미니맵에서 준보스와 보스를 알리는 표시 */
  mapMidBoss: ui(30, 30, draw.disc(30, '#ffa02a')), mapBoss: ui(38, 38, draw.disc(38, '#ff3a3a')),
  /** 마을 주민의 일을 알리는 표시. 머리 위, 미니맵, 지도에 함께 쓴다 */
  mkBoard: ui(60, 60, draw.disc(60, '#5d7fa8')), mkPedlar: ui(60, 60, draw.disc(60, '#b0713a')), mkSmith: ui(60, 60, draw.disc(60, '#a8483a')), mkGrocer: ui(60, 60, draw.disc(60, '#3f8a6c')),
  mkKeeper: ui(60, 60, draw.disc(60, '#7a5fa8')), mkMaster: ui(60, 60, draw.disc(60, '#c0912f')), mkStation: ui(60, 60, draw.disc(60, '#4a86a8')), mkInn: ui(60, 60, draw.disc(60, '#4a5490')),
  mkRank: ui(60, 60, draw.disc(60, '#8a8f98')), mkBell: ui(60, 60, draw.disc(60, '#4f7a6a')), mkTale: ui(60, 60, draw.disc(60, '#8a5a86')), mkArms: ui(60, 60, draw.disc(60, '#a8483a')), mkPaper: ui(60, 60, draw.disc(60, '#c0912f')), mkGuide: ui(60, 60, draw.disc(60, '#4a86a8')),
  mkGate: ui(60, 60, draw.disc(60, '#7a7466')), mkHorse: ui(60, 60, draw.disc(60, '#4a86a8')), mkBoat: ui(60, 60, draw.disc(60, '#2f7a8a')), mkBow: ui(60, 60, draw.disc(60, '#5f8a3a')),
  /** 글자 뒤에 까는 옅은 바탕, 주인공이 보는 쪽, 지도를 넓게 보는 표시 */
  uiTag: ui(160, 24, draw.panel(160, 24)), mapArrow: ui(40, 32, draw.disc(32, '#ffe08a')), uiZoom: ui(60, 60, draw.disc(60, '#4a5a78')),
  itFlameBow: item('#e0672a'), itTigerBow: item('#dfe6ee'),
} satisfies Record<string, ImageAsset>;
export type UiKey = keyof typeof UI_IMAGES;
