import { draw } from '../placeholder/images';
import type { ImageAsset } from './types';

const ui = (name: string, width: number, height: number, fn: ImageAsset['draw']): ImageAsset => ({
  url: `assets/ui/${name}.webp`, width, height, draw: fn,
});

export const UI_IMAGES = {
  uiStatus: ui('uiStatus', 400, 116, draw.panel(400, 116)),
  uiPortrait: ui('uiPortrait', 104, 104, draw.disc(104, '#3f6296')),
  uiAttack: ui('uiAttack', 152, 152, draw.disc(152, '#9c3530')),
  uiSkill: ui('uiSkill', 108, 108, draw.disc(108, '#b98524')),
  uiAutoOn: ui('uiAutoOn', 92, 92, draw.disc(92, '#4c8a45')),
  uiAutoOff: ui('uiAutoOff', 92, 92, draw.disc(92, '#33302e')),
  uiStick: ui('uiStick', 176, 176, draw.disc(176, 'rgba(20,18,16,.45)')),
  uiKnob: ui('uiKnob', 80, 80, draw.disc(80, '#b08d4f')),
  uiBar: ui('uiBar', 560, 76, draw.panel(560, 76)),
  uiMenuCharacter: ui('uiMenuCharacter', 68, 68, draw.disc(68, '#4d5f7c')),
  uiMenuSettings: ui('uiMenuSettings', 68, 68, draw.disc(68, '#5c5c5c')),
  uiMenuFullscreen: ui('uiMenuFullscreen', 68, 68, draw.disc(68, '#4f6b5a')),
  uiPanel: ui('uiPanel', 460, 400, draw.panel(460, 400)),
  uiButton: ui('uiButton', 260, 72, draw.panel(260, 72)),
  uiMapFrame: ui('uiMapFrame', 208, 122, draw.panel(208, 122)),
} satisfies Record<string, ImageAsset>;
export type UiKey = keyof typeof UI_IMAGES;
