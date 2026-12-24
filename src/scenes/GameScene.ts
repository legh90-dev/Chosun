import Phaser from 'phaser';
import { ActorView } from '../characters/ActorView';
import type { Projectile } from '../combat/Projectile';
import { createForestMap } from '../data/forestMap';
import type { Monster } from '../monsters/Monster';
import { Controls } from '../systems/Controls';
import type { Drop } from '../systems/Drop';
import { toScreen } from '../systems/iso';
import { World, type WorldEvent } from '../systems/World';
import { FloatingText } from './FloatingText';
import { ForestView } from './ForestView';
import type { UIScene, UISceneData } from './UIScene';

/** 화살이 지면에서 떠 있는 높이(픽셀) */
const SHOT_HEIGHT = 30;
/** 카메라가 따라붙는 빠르기(1/초). 클수록 바짝 따라간다 */
const CAMERA_FOLLOW_RATE = 7.5;

/** World를 진행시키고 그 상태를 화면에 옮긴다. */
export class GameScene extends Phaser.Scene {
  world!: World;
  controls!: Controls;
  private forest!: ForestView;
  private playerView!: ActorView;
  private floating!: FloatingText;
  private readonly monsterViews = new Map<Monster, ActorView>();
  private readonly shotViews = new Map<Projectile, Phaser.GameObjects.Image>();
  private readonly dropViews = new Map<Drop, Phaser.GameObjects.Image>();

  constructor() {
    super('Game');
  }

  create(): void {
    this.world = new World(createForestMap());
    this.controls = new Controls(this, () => {
      this.world.player.autoAttack = !this.world.player.autoAttack;
    });
    this.forest = new ForestView(this, this.world.map);
    this.playerView = new ActorView(this, this.world.player, 'archer', false);
    this.floating = new FloatingText(this);

    // 발이 아니라 몸통이 화면 중앙에 오도록 조금 올려서 따라간다.
    this.cameras.main.setBackgroundColor('#10170f');
    this.cameras.main.startFollow(this.playerView.sprite, false, 1, 1, 0, 30);

    const data: UISceneData = { world: this.world, controls: this.controls };
    this.scene.launch('UI', data);
  }

  update(_time: number, deltaMs: number): void {
    this.world.update(deltaMs / 1000, this.controls.read());
    for (const e of this.world.drainEvents()) this.onWorldEvent(e);

    // 프레임 속도와 무관하게 같은 빠르기로 따라가도록 경과 시간으로 보간 비율을 정한다.
    const lerp = 1 - Math.exp((-CAMERA_FOLLOW_RATE * Math.min(deltaMs, 250)) / 1000);
    this.cameras.main.setLerp(lerp, lerp);

    this.playerView.update();
    this.syncMonsters();
    this.syncShots();
    this.syncDrops();
    this.forest.update(this.world.player.pos);
  }

  private onWorldEvent(e: WorldEvent): void {
    const ui = this.scene.get('UI') as UIScene;
    const player = toScreen(this.world.player.pos);
    switch (e.type) {
      case 'damage': {
        const s = toScreen(e.pos);
        const hurt = e.target === 'player';
        this.floating.show(s.x, s.y - 72, `${e.amount}`, hurt ? '#ff6b57' : '#ffe9a8', hurt ? 26 : 22);
        if (hurt) this.cameras.main.shake(110, 0.004);
        break;
      }
      case 'pickup':
        this.floating.show(
          player.x + (e.kind === 'gold' ? 34 : -34), player.y - 84,
          e.kind === 'gold' ? `+${e.amount}냥` : `+${e.amount} 경험치`,
          e.kind === 'gold' ? '#ffd34d' : '#a6f28a', 17,
        );
        break;
      case 'levelUp':
        this.playLevelUp(player.x, player.y);
        ui.toast(`레벨 ${e.level} 달성!`, '#ffd34d');
        break;
      case 'skillFailed':
        ui.toast(e.reason === 'mp' ? '기력이 부족합니다' : '아직 사용할 수 없습니다', '#c9d6e8');
        break;
      case 'playerDeath':
        ui.showDeath();
        break;
      case 'monsterDeath':
        break; // 사망 연출은 ActorView가 상태를 보고 재생한다.
    }
  }

  private playLevelUp(x: number, y: number): void {
    const ring = this.add.ellipse(x, y, 60, 30).setStrokeStyle(5, 0xffd34d).setDepth(y - 1);
    this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
  }

  private syncMonsters(): void {
    syncViews(
      this.world.monsters, this.monsterViews,
      (m) => new ActorView(this, m, m.type, true),
      (view) => view.update(),
    );
  }

  private syncShots(): void {
    const place = (img: Phaser.GameObjects.Image, shot: Projectile) => {
      const { x, y } = toScreen(shot.pos);
      img.setPosition(x, y - SHOT_HEIGHT).setDepth(y);
    };
    syncViews(
      [...this.world.playerShots, ...this.world.monsterShots], this.shotViews,
      (shot) => {
        const img = this.add.image(0, 0, shot.kind);
        const d = toScreen(shot.dir);
        if (shot.kind !== 'ghostFire') img.setRotation(Math.atan2(d.y, d.x));
        if (shot.kind === 'piercingArrow') img.setScale(1.7);
        return img;
      },
      place,
    );
  }

  private syncDrops(): void {
    syncViews(
      this.world.drops, this.dropViews,
      (drop) => this.add.image(0, 0, drop.kind === 'gold' ? 'coin' : 'expOrb'),
      (img, drop) => {
        const { x, y } = toScreen(drop.pos);
        img.setPosition(x, y - 10 - drop.height * 38).setDepth(y);
      },
    );
  }
}

/** 모델 목록에 맞춰 View를 만들고, 갱신하고, 사라진 것은 제거한다. */
function syncViews<M, V extends { destroy(): void }>(
  models: readonly M[],
  views: Map<M, V>,
  create: (model: M) => V,
  update: (view: V, model: M) => void,
): void {
  const present = new Set(models);
  for (const [model, view] of views) {
    if (present.has(model)) continue;
    view.destroy();
    views.delete(model);
  }
  for (const model of models) {
    let view = views.get(model);
    if (!view) {
      view = create(model);
      views.set(model, view);
    }
    update(view, model);
  }
}
