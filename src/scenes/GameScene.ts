import Phaser from 'phaser';
import { addImage, imageScale } from '../assets/textures';
import type { ImageKey } from '../assets/manifest';
import { ActorView } from '../characters/ActorView';
import type { Projectile } from '../combat/Projectile';
import { createForestMap } from '../data/forestMap';
import { MONSTERS, type MonsterType } from '../data/monsters';
import type { Monster } from '../monsters/Monster';
import { Controls } from '../systems/Controls';
import type { Drop } from '../systems/Drop';
import { toScreen } from '../systems/iso';
import { settings } from '../systems/settings';
import { RENDER_SCALE } from '../systems/viewport';
import { World, type WorldEvent } from '../systems/World';
import { FONT } from '../ui/theme';
import { CombatEffects } from './CombatEffects';
import { FloatingText, createNumberFonts } from './FloatingText';
import { ForestView } from './ForestView';
import type { UIScene, UISceneData } from './UIScene';

/** 화살이 지면에서 떠 있는 높이(픽셀) */
const SHOT_HEIGHT = 52;
/** 카메라가 따라붙는 빠르기(1/초). 클수록 바짝 따라간다 */
const CAMERA_FOLLOW_RATE = 7.5;

const SOUL_TINT: Record<MonsterType, number> = { dhole: 0xffb47a, wraith: 0x8cc8ff, dokkaebi: 0x8ff0d0 };
const nameKey = (type: MonsterType): string => `name-${type}`;

/** World를 진행시키고 그 상태를 화면에 옮긴다. */
export class GameScene extends Phaser.Scene {
  world!: World;
  controls!: Controls;
  private forest!: ForestView;
  private playerView!: ActorView;
  private floating!: FloatingText;
  private effects!: CombatEffects;
  private ring!: Phaser.GameObjects.Image;
  /** 자동사냥 기준점 표시 */
  private anchorMark!: Phaser.GameObjects.Image;
  private waterSpots: { x: number; y: number }[] = [];
  /** 설정 창이 열려 있는 동안 게임을 멈춘다 */
  paused = false;
  private readonly spareImages: Phaser.GameObjects.Image[] = [];
  private readonly monsterViews = new Map<Monster, ActorView>();
  private readonly shotViews = new Map<Projectile, Phaser.GameObjects.Image>();
  private readonly dropViews = new Map<Drop, Phaser.GameObjects.Image>();

  constructor() {
    super('Game');
  }

  create(): void {
    createNumberFonts(this);
    this.createNameplates();
    this.world = new World(createForestMap());
    this.controls = new Controls(this, () => this.world.toggleAutoHunt());
    this.forest = new ForestView(this, this.world.map);
    this.playerView = new ActorView(this, this.world.player, 'archer', { gear: ['hornBow'] });
    this.ring = addImage(this, 'playerRing').setDepth(-1e6 + 15).setAlpha(0.8);
    this.anchorMark = addImage(this, 'playerRing').setDepth(-1e6 + 14).setTint(0x6fffc0);
    this.floating = new FloatingText(this);
    this.effects = new CombatEffects(this);
    const { ground, size } = this.world.map;
    ground.forEach((g, i) => {
      if (g === 'water') this.waterSpots.push(toScreen({ x: (i % size) + 0.5, y: Math.floor(i / size) + 0.5 }));
    });

    // 발이 아니라 몸통이 화면 중앙에 오도록 조금 올려서 따라간다.
    this.cameras.main.setBackgroundColor('#090f0d').setZoom(RENDER_SCALE);
    this.cameras.main.startFollow(this.playerView.sprite, false, 1, 1, 0, 46);

    const data: UISceneData = { world: this.world, controls: this.controls };
    this.scene.launch('UI', data);
  }

  update(_time: number, deltaMs: number): void {
    const intent = this.controls.read();
    if (this.paused) return;
    this.world.update(deltaMs / 1000, intent);
    for (const e of this.world.drainEvents()) this.onWorldEvent(e);

    // 프레임 속도와 무관하게 같은 빠르기로 따라가도록 경과 시간으로 보간 비율을 정한다.
    const lerp = 1 - Math.exp((-CAMERA_FOLLOW_RATE * Math.min(deltaMs, 250)) / 1000);
    this.cameras.main.setLerp(lerp, lerp);

    this.playerView.update(null);
    const { sprite } = this.playerView;
    this.ring.setPosition(sprite.x, sprite.y).setVisible(this.world.player.alive);
    const { anchor } = this.world.autoHunt;
    this.anchorMark.setVisible(anchor !== null);
    if (anchor) this.anchorMark.setPosition(toScreen(anchor).x, toScreen(anchor).y);
    this.syncMonsters();
    this.syncShots();
    this.syncDrops();
    this.forest.update(this.world.player.pos);
    this.effects.ambient(deltaMs, this.cameras.main.worldView, this.waterSpots);
  }

  private onWorldEvent(e: WorldEvent): void {
    const ui = this.scene.get('UI') as UIScene;
    const player = toScreen(this.world.player.pos);
    switch (e.type) {
      case 'damage': {
        const s = toScreen(e.pos);
        const hurt = e.target === 'player';
        if (settings.damageNumbers) this.floating.showNumber(s.x, s.y - 96, e.amount, hurt ? 'hurt' : e.crit ? 'crit' : 'normal');
        const d = toScreen(e.dir);
        if (hurt) this.effects.playerHurt(s.x, s.y - SHOT_HEIGHT);
        else this.effects.hit(s.x, s.y - SHOT_HEIGHT + 6, Math.atan2(d.y, d.x), e.crit);
        if (hurt || e.crit) this.shake(110, hurt ? 0.004 : 0.0025);
        break;
      }
      case 'pickup':
        if (e.kind === 'exp') this.effects.expGained(player.x, player.y);
        this.floating.show(
          player.x + (e.kind === 'gold' ? 44 : -44), player.y - 104,
          e.kind === 'gold' ? `+${e.amount}냥` : `+${e.amount} 경험치`,
          e.kind === 'gold' ? '#ffd34d' : '#a6f28a',
        );
        break;
      case 'levelUp':
        this.effects.levelUp(player.x, player.y);
        ui.toast(`레벨 ${e.level} 달성!`, '#ffd34d');
        break;
      case 'skillFailed':
        ui.toast(e.reason === 'mp' ? '기력이 부족합니다' : '아직 사용할 수 없습니다', '#c9d6e8');
        break;
      case 'playerDeath':
        ui.showDeath();
        break;
      case 'monsterDeath': {
        // 쓰러지는 동작은 ActorView가 상태를 보고 재생한다.
        const s = toScreen(e.monster.pos);
        this.effects.monsterDeath(s.x, s.y, SOUL_TINT[e.monster.type]);
        break;
      }
    }
  }

  private shake(duration: number, intensity: number): void {
    if (settings.shake) this.cameras.main.shake(duration, intensity);
  }

  /** 이름표는 종류마다 한 번만 그려 같은 텍스처를 함께 쓴다. */
  private createNameplates(): void {
    for (const type of Object.keys(MONSTERS) as MonsterType[]) {
      const tex = this.textures.createCanvas(nameKey(type), 160, 44)!;
      const c = tex.getContext();
      c.font = `bold 28px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 7;
      c.strokeStyle = '#120d0c';
      c.strokeText(MONSTERS[type].name, 80, 22);
      c.fillStyle = '#ffd9c4';
      c.fillText(MONSTERS[type].name, 80, 22);
      tex.refresh();
    }
  }

  private syncMonsters(): void {
    const view = this.cameras.main.worldView;
    syncViews(
      this.world.monsters, this.monsterViews,
      (m) => new ActorView(this, m, m.type, { nameplate: nameKey(m.type) }),
      (v, m) => {
        if (v.update(view) !== 'strike' || m.type !== 'dokkaebi') return;
        const at = toScreen({ x: m.pos.x + m.facing.x * 0.9, y: m.pos.y + m.facing.y * 0.9 });
        this.effects.slam(at.x, at.y);
        this.shake(140, 0.003);
      },
      (v) => v.destroy(),
    );
  }

  private syncShots(): void {
    syncViews(
      [...this.world.playerShots, ...this.world.monsterShots], this.shotViews,
      (shot) => {
        const img = this.takeImage(shot.kind);
        const d = toScreen(shot.dir);
        const angle = Math.atan2(d.y, d.x);
        if (shot.kind !== 'ghostFire') img.setRotation(angle);
        const from = toScreen(shot.pos);
        this.effects.release(shot.kind, from.x, from.y - SHOT_HEIGHT, angle, from.y);
        return img;
      },
      (img, shot) => {
        const { x, y } = toScreen(shot.pos);
        img.setPosition(x, y - SHOT_HEIGHT).setDepth(y + 1);
        this.effects.trail(shot.kind, x, y - SHOT_HEIGHT);
      },
      (img) => this.returnImage(img),
    );
  }

  private syncDrops(): void {
    syncViews(
      this.world.drops, this.dropViews,
      (drop) => this.takeImage(drop.kind === 'gold' ? 'coin' : 'expOrb'),
      (img, drop) => {
        const { x, y } = toScreen(drop.pos);
        img.setPosition(x, y - 12 - drop.height * 42).setDepth(y);
      },
      (img) => this.returnImage(img),
    );
  }

  /** 화살과 드롭처럼 자주 생겼다 사라지는 그림은 새로 만들지 않고 돌려 쓴다. */
  private takeImage(key: ImageKey): Phaser.GameObjects.Image {
    const img = this.spareImages.pop() ?? addImage(this, key);
    return img.setTexture(key).setScale(imageScale(this, key)).setRotation(0).setVisible(true);
  }

  private returnImage(img: Phaser.GameObjects.Image): void {
    this.spareImages.push(img.setVisible(false));
  }
}

/** 모델 목록에 맞춰 View를 만들고, 갱신하고, 사라진 것은 제거한다. */
function syncViews<M, V>(
  models: readonly M[],
  views: Map<M, V>,
  create: (model: M) => V,
  update: (view: V, model: M) => void,
  remove: (view: V) => void,
): void {
  const present = new Set(models);
  for (const [model, view] of views) {
    if (present.has(model)) continue;
    remove(view);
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
