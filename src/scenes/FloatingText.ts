import Phaser from 'phaser';
import { FONT } from '../ui/theme';

export type NumberStyle = 'normal' | 'crit' | 'hurt';

const DIGITS = '0123456789';
const CELL_W = 34;
const CELL_H = 52;
const STYLES: Record<NumberStyle, { colors: [string, string]; size: number }> = {
  normal: { colors: ['#fffbe8', '#f2c667'], size: 0.52 },
  crit: { colors: ['#fff0a8', '#ff5a24'], size: 0.86 },
  hurt: { colors: ['#ffc2b0', '#e0342c'], size: 0.62 },
};

/** 숫자를 한 번만 그려 두고 재사용하는 글꼴. 맞을 때마다 글자를 새로 그리지 않는다. */
export function createNumberFonts(scene: Phaser.Scene): void {
  for (const [name, { colors }] of Object.entries(STYLES)) {
    const key = `num-${name}`;
    const tex = scene.textures.createCanvas(key, CELL_W * DIGITS.length, CELL_H)!;
    const c = tex.getContext();
    c.font = `900 44px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const fill = c.createLinearGradient(0, 8, 0, CELL_H - 8);
    fill.addColorStop(0, colors[0]);
    fill.addColorStop(1, colors[1]);
    [...DIGITS].forEach((d, i) => {
      const x = CELL_W * (i + 0.5);
      c.lineWidth = 8;
      c.strokeStyle = '#1a0d0a';
      c.strokeText(d, x, CELL_H / 2 + 2);
      c.fillStyle = fill;
      c.fillText(d, x, CELL_H / 2 + 2);
    });
    tex.refresh();
    const config: Phaser.Types.GameObjects.BitmapText.RetroFontConfig = {
      image: key, width: CELL_W, height: CELL_H, chars: DIGITS, charsPerRow: DIGITS.length,
      'offset.x': 0, 'offset.y': 0, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 0,
    };
    scene.cache.bitmapFont.add(key, Phaser.GameObjects.RetroFont.Parse(scene, config));
  }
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
