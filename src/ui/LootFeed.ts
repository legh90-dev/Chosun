import type Phaser from 'phaser';
import { FONT } from './theme';

const ROWS = 4;
const ROW_H = 40;
const SHOW_MS = 5200;

interface Row {
  title: Phaser.GameObjects.Text;
  source: Phaser.GameObjects.Text;
}

/** 귀한 아이템을 얻은 기록. 최근 것이 위에 오고 잠시 뒤 사라진다. 글자는 네 줄을 돌려 쓴다. */
export class LootFeed {
  private readonly rows: Row[];
  private x = 0;
  private y = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const text = (size: number, color: string) =>
      scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color }).setStroke('#120d0c', 8).setScale(0.5).setDepth(1).setAlpha(0);
    this.rows = Array.from({ length: ROWS }, () => ({ title: text(18, '#ffffff'), source: text(13, '#d8ccb0') }));
  }

  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.place();
  }

  add(title: string, source: string, color: string): void {
    const row = this.rows.pop()!;
    this.rows.unshift(row);
    row.title.setText(title).setColor(color);
    row.source.setText(source ? `${source}에게서` : '');
    this.place();
    this.scene.tweens.killTweensOf([row.title, row.source]);
    for (const t of [row.title, row.source]) {
      t.setAlpha(1);
      this.scene.tweens.add({ targets: t, alpha: 0, delay: SHOW_MS, duration: 500 });
    }
  }

  private place(): void {
    this.rows.forEach(({ title, source }, i) => {
      title.setPosition(this.x, this.y + i * ROW_H);
      source.setPosition(this.x + 2, this.y + i * ROW_H + 21);
    });
  }
}
