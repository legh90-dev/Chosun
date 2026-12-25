import Phaser from 'phaser';
import { GLYPHS } from '../characters/ActorView';
import { MONSTERS, type MonsterRank, type MonsterType } from '../data/monsters';
import { FONT } from '../ui/theme';

export const nameFrame = (type: MonsterType): string => `name-${type}`;

export type NumberStyle = 'normal' | 'crit' | 'hurt' | 'poison';
const NAME_COLOR: Record<MonsterRank, string> = { normal: '#ffd9c4', midboss: '#ffb35c', boss: '#ff7a6a' };
const [NAME_W, NAME_H] = [168, 42];
const NAME_COLS = 6;

const DIGITS = '0123456789';
const CELL_W = 34;
const CELL_H = 52;
const STYLES: Record<NumberStyle, { colors: [string, string]; size: number }> = {
  normal: { colors: ['#fffbe8', '#f2c667'], size: 0.52 },
  crit: { colors: ['#fff0a8', '#ff5a24'], size: 0.86 },
  hurt: { colors: ['#ffc2b0', '#e0342c'], size: 0.62 },
  poison: { colors: ['#eaffb8', '#5fae2c'], size: 0.5 },
};

/** 숫자와 몬스터 이름을 텍스처 한 장에 한 번만 그려 둔다. 맞을 때마다 글자를 새로 그리지 않는다. */
export function createGlyphs(scene: Phaser.Scene): void {
  // 캐릭터를 바꿔 다시 들어왔을 때는 처음에 그린 것을 그대로 쓴다.
  if (scene.textures.exists(GLYPHS)) return;
  const tex = scene.textures.createCanvas(GLYPHS, 1024, 768)!;
  const c = tex.getContext();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  Object.entries(STYLES).forEach(([name, { colors }], row) => {
    const top = row * CELL_H;
    c.font = `900 44px ${FONT}`;
    c.lineWidth = 8;
    const fill = c.createLinearGradient(0, top + 8, 0, top + CELL_H - 8);
    fill.addColorStop(0, colors[0]);
    fill.addColorStop(1, colors[1]);
    [...DIGITS].forEach((d, i) => {
      const x = CELL_W * (i + 0.5);
      c.strokeStyle = '#1a0d0a';
      c.strokeText(d, x, top + CELL_H / 2 + 2);
      c.fillStyle = fill;
      c.fillText(d, x, top + CELL_H / 2 + 2);
    });
    const config: Phaser.Types.GameObjects.BitmapText.RetroFontConfig = {
      image: GLYPHS, width: CELL_W, height: CELL_H, chars: DIGITS, charsPerRow: DIGITS.length,
      'offset.x': 0, 'offset.y': top, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 0,
    };
    scene.cache.bitmapFont.add(`num-${name}`, Phaser.GameObjects.RetroFont.Parse(scene, config));
  });
  (Object.keys(MONSTERS) as MonsterType[]).forEach((type, i) => {
    const x = (i % NAME_COLS) * (NAME_W + 2);
    const y = CELL_H * 4 + 4 + Math.floor(i / NAME_COLS) * (NAME_H + 2);
    c.font = `bold 27px ${FONT}`;
    c.lineWidth = 7;
    c.strokeStyle = '#120d0c';
    // 긴 이름은 칸에 맞게 조금 좁혀 쓴다.
    c.strokeText(MONSTERS[type].name, x + NAME_W / 2, y + NAME_H / 2, NAME_W - 8);
    c.fillStyle = NAME_COLOR[MONSTERS[type].rank];
    c.fillText(MONSTERS[type].name, x + NAME_W / 2, y + NAME_H / 2, NAME_W - 8);
    tex.add(nameFrame(type), 0, x, y, NAME_W, NAME_H);
  });
  tex.refresh();
}

/** 피해량과 획득 알림. 객체를 재사용한다. */
export class FloatingText {
  private readonly numbers: Phaser.GameObjects.BitmapText[] = [];
  private readonly texts: Phaser.GameObjects.Text[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  showNumber(x: number, y: number, amount: number, style: NumberStyle): void {
    const { size } = STYLES[style];
    const text = this.numbers.pop() ?? this.scene.add.bitmapText(0, 0, 'num-normal', '').setOrigin(0.5).setLetterSpacing(-8);
    text
      .setFont(`num-${style}`)
      .setText(`${amount}`)
      .setPosition(x + Phaser.Math.Between(-16, 16), y)
      .setDepth(9.6e5)
      .setAlpha(1)
      .setScale(size * 1.9)
      .setVisible(true);
    this.scene.tweens.add({ targets: text, scale: size, duration: 130, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: text, y: y - (style === 'crit' ? 66 : 48), alpha: { from: 1, to: 0, ease: 'Quart.easeIn' },
      duration: style === 'crit' ? 950 : 750, ease: 'Cubic.easeOut',
      onComplete: () => {
        text.setVisible(false);
        this.numbers.push(text);
      },
    });
  }

  show(x: number, y: number, message: string, color: string): void {
    const text =
      this.texts.pop() ??
      this.scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: 34 }).setStroke('#14100e', 7).setOrigin(0.5).setScale(0.5);
    text.setText(message).setColor(color).setPosition(x, y).setDepth(9.5e5).setAlpha(1).setVisible(true);
    this.scene.tweens.add({
      targets: text, y: y - 38, alpha: { from: 1, to: 0, ease: 'Quad.easeIn' }, duration: 850,
      onComplete: () => {
        text.setVisible(false);
        this.texts.push(text);
      },
    });
  }
}
