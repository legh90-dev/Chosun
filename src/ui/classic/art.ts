import swordsman from '../../assets/front/swordsman.webp';
import archer from '../../assets/front/archer.webp';
import swordsmanYard from '../../assets/front/swordsmanYard.webp';
import archerYard from '../../assets/front/archerYard.webp';
import hanyang from '../../assets/front/hanyang.webp';
import logo from '../../assets/front/logo.webp';
import type { ClassId } from '../../data/classes';

/**
 * 첫 화면에만 쓰는 큰 그림. 전투에서 쓰는 그림(assets/manifest)과는 따로 둔다. node tools/art/front.mjs로 다시 그린다.
 * 도사, 승려, 격투가는 그림이 생기면 여기에 한 줄을 더한다. 규격은 docs/v0.15.3-classic-ui.md에 있다.
 */
export interface ClassArt {
  /** 1000×1300, 투명 배경, 발바닥이 아래에서 50px 위 */
  figure: string;
  /** 1600×900 */
  yard: string;
  /** 자리에 보일 얼굴의 가운데(그림의 가로, 세로에 대한 비율) */
  face: readonly [x: number, y: number];
}
export const CLASS_ART: Partial<Record<ClassId, ClassArt>> = {
  swordsman: { figure: swordsman, yard: swordsmanYard, face: [0.526, 0.165] },
  archer: { figure: archer, yard: archerYard, face: [0.526, 0.165] },
};
export const HANYANG = hanyang;
export const LOGO = logo;

const figures = new Map<string, HTMLImageElement>();
/** 고를 때마다 깜박이지 않게 한 번 만든 그림을 다시 쓴다 */
export function figureImage(id: ClassId): HTMLImageElement | null {
  const art = CLASS_ART[id];
  if (!art) return null;
  let img = figures.get(id);
  if (!img) {
    img = new Image();
    img.src = art.figure;
    img.alt = '';
    img.draggable = false;
    figures.set(id, img);
  }
  return img;
}
/** 고르기 전에 미리 받아 둔다 */
export function preloadFigures(): void {
  for (const [id, art] of Object.entries(CLASS_ART)) {
    figureImage(id as ClassId);
    new Image().src = art.yard;
  }
}
