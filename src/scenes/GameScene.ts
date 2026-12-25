import Phaser from 'phaser';
import { addImage, setImage } from '../assets/textures';
import type { ImageKey } from '../assets/manifest';
import { ActorView } from '../characters/ActorView';
import type { Projectile } from '../combat/Projectile';
import { createForestMap } from '../data/forestMap';
import { GRADES, itemDef } from '../data/items';
import { MASTERY_LEVELS, SKILLS, type SkillId } from '../data/skills';
import type { MonsterType } from '../data/monsters';
import type { Monster } from '../monsters/Monster';
import { Controls } from '../systems/Controls';
import type { Drop } from '../systems/Drop';
import { toScreen } from '../systems/iso';
import { loadTimes } from '../systems/perf';
import { SaveGame, browserStorage } from '../systems/save';
import { settings } from '../systems/settings';
import { autoQuality, viewport } from '../systems/viewport';
import { withObject } from '../systems/text';
import { World, type WorldEvent } from '../systems/World';
import { CombatEffects } from './CombatEffects';
import { FloatingText, createGlyphs, nameFrame } from './FloatingText';
import { ForestView } from './ForestView';
import { itemIcon } from '../ui/icons';
import type { UIScene, UISceneData } from './UIScene';

/** 화살이 지면에서 떠 있는 높이(픽셀) */
const SHOT_HEIGHT = 52;
/** 카메라가 따라붙는 빠르기(1/초). 클수록 바짝 따라간다 */
const CAMERA_FOLLOW_RATE = 7.5;

/** 자동 저장과 상점 갱신을 확인하는 간격(ms) */
const SAVE_INTERVAL = 5000;
/** 숙련도가 오른 양을 모아 한 번에 보여 주는 간격(ms) */
const MASTERY_TEXT_INTERVAL = 1200;

const SKILL_FAIL = {
  mp: '기력이 부족합니다', cooldown: '아직 사용할 수 없습니다', useless: '이미 HP와 MP가 가득합니다', empty: '장착한 무공이 없습니다',
} as const;

const SOUL_TINT: Record<MonsterType, number> = { dhole: 0xffb47a, wraith: 0x8cc8ff, dokkaebi: 0x8ff0d0 };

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
  /** 수벽이 남아 있는 동안 몸을 감싸는 빛 */
  private aura!: Phaser.GameObjects.Image;
  private saveGame!: SaveGame;
  private saveWarned = false;
  private saveTimer = 0;
  private masteryTimer = 0;
  private readonly masteryGains = new Map<SkillId, number>();
  private waterSpots: { x: number; y: number }[] = [];
  /** 설정 창이 열려 있는 동안 게임을 멈춘다 */
  paused = false;
  private readonly shots: Projectile[] = [];
  private readonly spareImages: Phaser.GameObjects.Image[] = [];
  private readonly monsterViews = new Map<Monster, ActorView>();
  private readonly shotViews = new Map<Projectile, Phaser.GameObjects.Image>();
  private readonly dropViews = new Map<Drop, Phaser.GameObjects.Image>();

  constructor() {
    super('Game');
  }

  create(): void {
    createGlyphs(this);
    this.world = new World(createForestMap());
    this.saveGame = new SaveGame(this.world, browserStorage());
    const loaded = this.saveGame.load();
    this.controls = new Controls(this, () => this.world.toggleAutoHunt());
    this.forest = new ForestView(this, this.world.map);
    this.playerView = new ActorView(this, this.world.player, 'archer', { gear: ['hornBow'] });
    this.ring = addImage(this, 'playerRing').setDepth(-1e6 + 15).setAlpha(0.8);
    this.anchorMark = addImage(this, 'playerRing').setDepth(-1e6 + 14).setTint(0x6fffc0);
    this.aura = addImage(this, 'glow').setTint(0x6fc8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setVisible(false);
    this.floating = new FloatingText(this);
    this.effects = new CombatEffects(this);
    const { ground, size } = this.world.map;
    ground.forEach((g, i) => {
      if (g === 'water') this.waterSpots.push(toScreen({ x: (i % size) + 0.5, y: Math.floor(i / size) + 0.5 }));
    });

    // 발이 아니라 몸통이 화면 중앙에 오도록 조금 올려서 따라간다.
    this.cameras.main.setZoom(viewport.scale);
    this.cameras.main.startFollow(this.playerView.sprite, false, 1, 1, 0, 46);

    const data: UISceneData = { world: this.world, controls: this.controls };
    this.scene.launch('UI', data);
    this.scene.get('UI').events.once(Phaser.Scenes.Events.CREATE, () => {
      if (loaded === 'broken') (this.scene.get('UI') as UIScene).toast('저장 기록을 읽지 못해 새로 시작합니다', '#ffb4a0');
      this.persist();
    });
    // 창을 닫거나 다른 앱으로 넘어갈 때 마지막 상태를 남긴다.
    window.addEventListener('pagehide', () => this.persist());
    document.addEventListener('visibilitychange', () => document.hidden && this.persist());
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => (loadTimes.ready = performance.now()));
  }

  /** 저장하고, 저장할 수 없는 환경이면 한 번만 알린다. */
  persist(): void {
    this.world.shop.refresh();
    if (this.saveGame.save() || this.saveWarned) return;
    this.saveWarned = true;
    (this.scene.get('UI') as UIScene).toast('이 브라우저에는 진행 상황이 저장되지 않습니다', '#ffb4a0');
  }

  update(_time: number, deltaMs: number): void {
    autoQuality.update(this.game, this.game.loop.rawDelta);
    const intent = this.controls.read();
    if ((this.saveTimer += deltaMs) > SAVE_INTERVAL) {
      this.saveTimer = 0;
      this.persist();
    }
    if (this.paused) return;
    this.world.update(deltaMs / 1000, intent);
    for (const e of this.world.drainEvents()) this.onWorldEvent(e);

    // 프레임 속도와 무관하게 같은 빠르기로 따라가도록 경과 시간으로 보간 비율을 정한다.
    const lerp = 1 - Math.exp((-CAMERA_FOLLOW_RATE * Math.min(deltaMs, 250)) / 1000);
    this.cameras.main.setLerp(lerp, lerp);

    this.playerView.update(null);
    const { sprite } = this.playerView;
    this.ring.setPosition(sprite.x, sprite.y).setVisible(this.world.player.alive);
    this.aura.setVisible(this.world.player.shield !== null);
    if (this.aura.visible) this.aura.setPosition(sprite.x, sprite.y - 42).setDepth(sprite.y + 1).setScale(2.1 + Math.sin(_time / 180) * 0.12);
    this.showMasteryGains(deltaMs, sprite.x, sprite.y);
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
      case 'miss': {
        const s = toScreen(e.pos);
        if (settings.damageNumbers) this.floating.show(s.x, s.y - 100, e.target === 'player' ? '회피' : '빗나감', e.target === 'player' ? '#a8f0d8' : '#c9c2b2');
        break;
      }
      case 'absorb':
        this.effects.absorbed(player.x, player.y - SHOT_HEIGHT);
        if (settings.damageNumbers) this.floating.show(player.x, player.y - 112, `흡수 ${e.amount}`, '#8fd8ff');
        break;
      case 'bagFull':
        ui.toast('가방이 가득 찼습니다', '#ffb4a0');
        break;
      case 'skillUsed': {
        const s = toScreen(e.from);
        this.effects.skill(e.id, s.x, s.y, e.radius);
        if (e.restored) this.floating.show(s.x, s.y - 112, `+${e.restored.amount} ${e.restored.stat.toUpperCase()}`, e.restored.stat === 'hp' ? '#ffa79a' : '#9fd0ff');
        break;
      }
      case 'mastery':
        this.masteryGains.set(e.id, (this.masteryGains.get(e.id) ?? 0) + e.gain);
        if (e.level === undefined) break;
        this.effects.levelUp(player.x, player.y);
        ui.toast(`${SKILLS[e.id].skillName} ${MASTERY_LEVELS[e.level].name}의 경지에 올랐습니다!`, '#ffd97c');
        break;
      case 'pickup':
        if (e.kind === 'item') {
          const def = itemDef(e.itemId);
          this.floating.show(player.x, player.y - 128, `+${def.name}`, GRADES[def.grade].color);
          if (def.type === 'book' || !['common', 'uncommon'].includes(def.grade)) ui.toast(`${withObject(def.name)} 얻었습니다!`, GRADES[def.grade].color);
          break;
        }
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
        ui.toast(SKILL_FAIL[e.reason], '#c9d6e8');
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

  /** 맞힐 때마다 글자를 띄우면 어지러우므로 잠시 모았다가 보여 준다. */
  private showMasteryGains(deltaMs: number, x: number, y: number): void {
    if (this.masteryGains.size === 0 || (this.masteryTimer += deltaMs) < MASTERY_TEXT_INTERVAL) return;
    this.masteryTimer = 0;
    let row = 0;
    for (const [id, gain] of this.masteryGains) this.floating.show(x, y - 150 - 22 * row++, `${SKILLS[id].skillName} 숙련 +${gain.toFixed(2)}%`, '#ffe08a');
    this.masteryGains.clear();
  }

  get activeEffects(): number {
    return this.effects.activeCount;
  }

  private shake(duration: number, intensity: number): void {
    if (settings.shake) this.cameras.main.shake(duration, intensity);
  }

  private syncMonsters(): void {
    const view = this.cameras.main.worldView;
    syncViews(
      this.world.monsters, this.monsterViews,
      (m) => new ActorView(this, m, m.type, { nameplate: nameFrame(m.type) }),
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
    const { shots } = this;
    shots.length = 0;
    shots.push(...this.world.playerShots, ...this.world.monsterShots);
    syncViews(
      shots, this.shotViews,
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
      (drop) => (drop.kind === 'item' ? this.takeImage(itemIcon(itemDef(drop.itemId))).setDisplaySize(34, 34) : this.takeImage(drop.kind === 'gold' ? 'coin' : 'expOrb')),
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
    return setImage(img, key).setRotation(0).setVisible(true);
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
  for (const [model, view] of views) {
    if (models.includes(model)) continue;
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
