import Phaser from 'phaser';
import type { ActorSheetKey, GearKey, ImageKey } from '../assets/manifest';
import { MONSTER_SHEETS } from '../assets/manifest/monsters';
import { addImage, loadSheet, setImage, sheetReady, unloadSheet } from '../assets/textures';
import { loadBosses, loadZone, unloadZone } from '../assets/zoneAssets';
import { ActorView } from '../characters/ActorView';
import { PlayerView } from '../characters/PlayerView';
import type { Projectile } from '../combat/Projectile';
import { classDef, type ClassId } from '../data/classes';
import { TOWN_OPEN } from '../data/features';
import { createPlaceMap, placeOf } from '../data/gameMap';
import { GRADES, itemDef, type EquipmentItem } from '../data/items';
import { MASTERY_LEVELS, SKILLS, atMastery, type SkillId } from '../data/skills';
import type { WeaponEffectId } from '../data/weaponEffects';
import { TALK_RANGE, isTown, placeDef, townDef, type NpcDef, type PlaceId, type TownId } from '../data/town';
import { bgmOf } from '../data/sounds';
import { huntExp, zoneDef, type ZoneId } from '../data/zones';
import type { Monster } from '../monsters/Monster';
import { backGuard } from '../systems/backGuard';
import type { Account } from '../systems/authority';
import { ArtPreview } from '../systems/ArtPreview';
import type { ArtPick } from '../ui/ArtPreviewBar';
import { RISE_SOUND, riseOf } from '../data/mastery';
import { ArtAscend } from './ArtAscend';
import { Controls } from '../systems/Controls';
import type { Drop } from '../systems/Drop';
import { toScreen } from '../systems/iso';
import { dist, normalize, type Vec2 } from '../systems/math';
import { LocalTown, type TownServices } from '../systems/localTown';
import { loadTimes } from '../systems/perf';
import type { RideResult, RideWay } from '../systems/ride';
import type { OnlineGame, Ranking } from '../online/OnlineGame';
import type { StorageAnswer } from '../online/PlayLink';
import type { StorageMove } from '../online/storage';
import type { SaveGame } from '../systems/roster';
import { browserStorage } from '../systems/save';
import { settings } from '../systems/settings';
import { setAmbience, tickAmbience } from '../systems/ambience';
import { audio, play } from '../systems/AudioManager';
import { withSubject } from '../systems/text';
import { refitCamera } from '../systems/rescale';
import { autoQuality, fieldZoom } from '../systems/viewport';
import type { TravelResult, World, WorldEvent } from '../systems/World';
import { itemIcon } from '../ui/icons';
import { CombatEffects, SHOT_HEIGHT } from './CombatEffects';
import { BowSounds, SwordSounds, soundsFor } from './combatSounds';
import { BowArts } from './BowArts';
import { isBowArt } from './bowLooks';
import { SevenBlades } from './SevenBlades';
import { RoyalBow } from './RoyalBow';
import { SwordArts } from './SwordArts';
import { SwordOrbs } from './SwordOrbs';
import { HonorAura } from './HonorAura';
import { ORB_LOOKS } from './orbLooks';
import { isSlashArt } from './slashLooks';
import { FloatingText, createGlyphs, nameFrame } from './FloatingText';
import type { ExitResult } from '../ui/ExitDialog';
import type { SelectSceneData } from './SelectScene';
import type { UIScene, UISceneData } from './UIScene';
import { TownView } from './TownView';
import { ZoneView } from './ZoneView';

/** 카메라가 따라붙는 빠르기(1/초). 클수록 바짝 따라간다 */
const CAMERA_FOLLOW_RATE = 7.5;

/** 자동 저장과 상점 갱신을 확인하는 간격(ms) */
const SAVE_INTERVAL = 5000;
/** 숙련도가 오른 양을 모아 한 번에 보여 주는 간격(ms) */
const MASTERY_TEXT_INTERVAL = 1200;
/** 화면에서 이만큼(px) 안에 든 몬스터만 그림을 만들고, 더 멀어지면 없앤다 */
const VIEW_NEAR = 220;
const VIEW_FAR = 460;

/** 특수 효과가 있는 검이 남기는 칼자국의 색 */
const SLASH_TINT: Record<WeaponEffectId, number> = { flameBurst: 0xffa050, tigerFang: 0xb8e4ff };

/** 카메라가 발보다 이만큼 위를 가운데에 둔다 */
const FOLLOW_Y = 46;
/** 미리 보기에서 보여 줄 일 */
const TRIAL_EVENTS = new Set<WorldEvent['type']>(['slash', 'skillUsed', 'orbHit', 'damage']);
/** 아무것도 보이지 않는 자리 */
const NOWHERE = new Phaser.Geom.Rectangle(1e9, 1e9, 0, 0);

const SKILL_FAIL = {
  mp: '기력이 부족합니다', cooldown: '아직 사용할 수 없습니다', useless: '이미 HP와 MP가 가득합니다', empty: '장착한 무공이 없습니다',
} as const;

export interface GameSceneData {
  world: World;
  account: Account;
  saveGame: SaveGame;
  /** recovered는 상한 기록 대신 바로 전 기록으로 시작한 것 */
  loaded: 'loaded' | 'recovered';
  online?: OnlineGame;
}

/** World를 진행시키고 그 상태를 화면에 옮긴다. */
export class GameScene extends Phaser.Scene {
  world!: World;
  private account!: Account;
  controls!: Controls;
  private saveGame!: SaveGame;
  private online?: OnlineGame;
  private loaded!: GameSceneData['loaded'];
  private zoneView!: ZoneView;
  /** 마을에 있을 때만 있다 */
  private townView: TownView | null = null;
  private playerView!: PlayerView;
  /** 지금 손에 든 무기의 모습 */
  private weapon!: GearKey;
  private weaponWanted!: GearKey;
  /** 칼을 번갈아 좌우로 휘두른다 */
  private swings = 0;
  /** 이 화면이 끝날 때 함께 거두는 창의 이벤트 */
  private listeners!: AbortController;
  /** 캐릭터 선택 화면으로 나가는 중 */
  private leaving = false;
  /** 나가기 전에 저장이 끝나기를 기다리는 중 */
  private closing = false;
  private floating!: FloatingText;
  private effects!: CombatEffects;
  private orbs!: SwordOrbs;
  private arts!: SwordArts;
  /** 칠지도를 들었을 때의 기본 공격 */
  private seven!: SevenBlades;
  private royal!: RoyalBow;
  private bows!: BowArts;
  private rises!: ArtAscend;
  private readonly bow = new BowSounds();
  private readonly sword = new SwordSounds();
  private ring!: Phaser.GameObjects.Image;
  /** 자동사냥 기준점 표시 */
  private anchorMark!: Phaser.GameObjects.Image;
  /** 수벽이 남아 있는 동안 몸을 감싸는 빛 */
  private aura!: Phaser.GameObjects.Image;
  private honor!: HonorAura;
  /** 범위 공격이 떨어질 자리: 전체 범위와 차오르는 안쪽이 한 쌍 */
  private danger!: Phaser.GameObjects.Image[][];
  private saveWarned = false;
  /** 관리자의 무공 미리 보기. 있는 동안 진짜 게임은 멈춘다 */
  private trial: { art: ArtPreview; view: PlayerView; marks: Phaser.GameObjects.Image[] } | null = null;
  private saveTimer = 0;
  private masteryTimer = 0;
  private readonly masteryGains = new Map<SkillId, number>();
  private waterSpots: Vec2[] = [];
  /** 설정 창이 열려 있는 동안 게임을 멈춘다 */
  paused = false;
  /** 앞에 닿았지만 다른 창이 열려 있어 아직 말을 걸지 못한 주민 */
  private waiting: NpcDef | null = null;
  /** 사냥터를 옮기는 중 */
  traveling = false;
  private readonly shots: Projectile[] = [];
  private readonly spareImages: Phaser.GameObjects.Image[] = [];
  private readonly nearMonsters: Monster[] = [];
  private readonly monsterViews = new Map<Monster, ActorView>();
  private readonly shotViews = new Map<Projectile, Phaser.GameObjects.Image>();
  private readonly dropViews = new Map<Drop, Phaser.GameObjects.Image>();

  constructor() {
    super('Game');
  }

  init(data: GameSceneData): void {
    this.online = undefined;
    Object.assign(this, data);
    // 캐릭터를 바꾸면 같은 화면 객체를 다시 쓰므로 지난 캐릭터의 것을 비운다.
    for (const views of [this.monsterViews, this.shotViews, this.dropViews, this.masteryGains]) views.clear();
    for (const list of [this.shots, this.spareImages, this.nearMonsters]) list.length = 0;
    this.waiting = null;
    this.paused = this.traveling = this.leaving = this.closing = this.saveWarned = false;
    this.trial = null;
    this.saveTimer = this.masteryTimer = this.swings = 0;
    this.pickupLine.at = 0;
    this.listeners = new AbortController();
  }

  create(): void {
    createGlyphs(this);
    audio.preload('common', this.world.player.classId === 'archer' ? 'archer' : 'swordsman', 'monster', 'item', 'weapon', 'forge');
    this.controls = new Controls(this, () => this.world.toggleAutoHunt());
    const { look } = classDef(this.world.player.classId);
    this.weapon = this.weaponWanted = look.gear;
    this.playerView = new PlayerView(this, this.world.player, look.sheet as ActorSheetKey, look.gear);
    this.ring = addImage(this, 'playerRing').setDepth(-1e6 + 15).setAlpha(0.8);
    this.anchorMark = addImage(this, 'playerRing').setDepth(-1e6 + 14).setTint(0x6fffc0);
    this.aura = addImage(this, 'glow').setTint(0x6fc8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setVisible(false);
    this.danger = [];
    this.floating = new FloatingText(this);
    this.effects = new CombatEffects(this);
    this.orbs = new SwordOrbs(this, this.effects);
    this.arts = new SwordArts(this, this.effects);
    this.seven = new SevenBlades(this.effects, () => this.time.now);
    this.royal = new RoyalBow(this.effects);
    this.bows = new BowArts(this, this.effects);
    this.rises = new ArtAscend(this, this.effects);
    this.honor = new HonorAura(this, this.effects);

    // 발이 아니라 몸통이 화면 중앙에 오도록 조금 올려서 따라간다.
    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.fitCamera, this));
    this.cameras.main.startFollow(this.playerView.sprite, false, 1, 1, 0, FOLLOW_Y);
    this.showZone();

    const data: UISceneData = { world: this.world, account: this.account, controls: this.controls };
    this.scene.launch('UI', data);
    this.scene.get('UI').events.once(Phaser.Scenes.Events.CREATE, () => {
      this.ui.showPlaceName();
      if (this.loaded === 'recovered') this.ui.toast('저장 기록이 상해 바로 전 기록으로 되살렸습니다', '#ffb4a0');
      const { rescued } = this.online ?? {};
      if (rescued?.kills) this.ui.toast(`지난번에 보내지 못한 사냥 기록을 되살렸습니다 (처치 ${rescued.kills}마리${rescued.why === 'refused' ? ', 일부는 서버가 받지 않음' : ''})`, '#c9d6e8');
      if (rescued?.lost) this.ui.toast(`${rescued.why === 'taken_over' ? '다른 기기나 창에서 이어 접속해 ' : ''}보내지 못한 사냥 기록을 반영하지 못했습니다 (처치 ${rescued.lost}마리)`, '#ffb4a0');
      this.persist();
      // 이때부터 나갈 때까지 뒤로가기는 페이지를 떠나지 않고 창을 닫거나 종료를 묻는다.
      backGuard().arm(() => this.settled && this.ui.goBack());
    });
    if (this.online) this.online.onRefused = () => this.ui.toast('서버가 받지 않은 일이 있어 서버의 기록으로 맞췄습니다', '#ffb4a0');
    // 창을 닫거나 다른 앱으로 넘어갈 때 마지막 상태를 남긴다.
    const { signal } = this.listeners;
    const persistNow = () => {
      this.persist();
      this.saveGame.roster.hurry();
    };
    window.addEventListener('pagehide', persistNow, { signal });
    window.addEventListener('online', () => this.online?.wake(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) persistNow();
      else this.online?.wake();
    }, { signal });
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => (loadTimes.ready = performance.now()));
  }

  /** 화면 크기에 맞춰 보이는 배율만 바꾸고, 보던 곳을 그대로 가운데에 둔다. 게임 규칙은 모두 칸 단위라서 달라지지 않는다. */
  private fitCamera(): void {
    refitCamera(this.cameras.main, fieldZoom(this), true);
    this.townView?.layout();
  }

  /** 지금 캐릭터의 이름표 */
  get characterId(): string {
    return this.saveGame.id;
  }

  get remote(): boolean {
    return this.saveGame.roster.remote;
  }

  /** 서버의 랭킹을 묻는 길. 온라인에서만 있다 */
  get ranking(): ((from: number, classId: ClassId | null) => Promise<Ranking>) | null {
    const { online } = this;
    return online ? (from, classId) => (classId ? online.classRanking(from, classId) : online.ranking(from)) : null;
  }

  /** 마을의 대장간, 보따리상, 게시판. 온라인이면 서버가, 아니면 이 기기가 맡는다 */
  get town(): TownServices | null {
    return TOWN_OPEN ? this.services : null;
  }

  private get services(): TownServices {
    return this.online?.town ?? new LocalTown(this.world, browserStorage(), () => void this.persist());
  }

  /** 계정 공유 창고. 온라인에서만 있다 */
  get storage(): ((moves: readonly StorageMove[]) => Promise<StorageAnswer>) | null {
    const { online } = this;
    return online ? (moves) => online.accountStorage(moves) : null;
  }

  private get ui(): UIScene {
    return this.scene.get('UI') as UIScene;
  }

  private get place(): PlaceId {
    return placeOf(this.world.map).id;
  }

  /** 지금 사냥터의 지형을 새로 만들고, 준보스의 그림을 뒤에서 불러온다. */
  private showZone(): void {
    const { map } = this.world;
    this.zoneView = new ZoneView(this, map);
    this.townView = map.town ? new TownView(this, map.town, (npc) => this.goToNpc(npc), (at) => this.zoneView.hides(at)) : null;
    const { id, look } = placeOf(map);
    this.effects.setZone(look);
    setAmbience(look.sound);
    audio.setBgm(bgmOf(id));
    this.waterSpots = map.ground.flatMap((g, i) => (g === 'water' ? [toScreen({ x: (i % map.size) + 0.5, y: Math.floor(i / map.size) + 0.5 })] : []));
    void loadBosses(this, id).then(() => {
      // 불러오는 사이에 다른 사냥터로 떠났으면 바로 내린다.
      const now = this.place;
      if (now !== id && !this.traveling) unloadZone(this, id, now);
    });
  }

  /** 삯 없이 옮긴다. 마을로 가거나, 떠나온 사냥터로 돌아가거나, 걸어서 이웃 사냥터로 넘을 때다. 그림을 모두 불러온 뒤에 옮기므로 빈 화면이 보이지 않는다. */
  async travel(to: PlaceId): Promise<TravelResult> {
    const { world, ui } = this;
    const result = world.canTravel(to);
    if (this.traveling || result !== 'ok') return result;
    const from = this.place;
    this.traveling = true;
    ui.beginTravel(placeDef(to));
    play('common-travel');
    const start = performance.now();
    const { playerStart } = createPlaceMap(to, world.zone!.id);
    await Promise.all([loadZone(this, to, playerStart), new Promise((done) => this.time.delayedCall(320, done))]);
    if (isTown(to)) world.goTown(to);
    else world.travel(to);
    this.settleIn(from, start);
    return 'ok';
  }

  /**
   * 삯을 내고 사냥터로 바로 떠난다. 팔도 지도, 사냥터 메뉴, 역참과 나루가 모두 이 길로 온다. 그림을 먼저 받아 두고, 서버가 보냈다고 답한 뒤에만 옮긴다.
   * 떠나지 못하면 있던 자리에서 그대로 이어 가고 까닭을 알린다.
   */
  async ride(to: ZoneId, price: number, by?: RideWay): Promise<RideResult | 'dead' | 'offline' | 'busy'> {
    const { world, ui } = this;
    const can = world.canTravel(to);
    if (this.traveling || this.leaving || this.closing) return 'busy';
    if (can !== 'ok') return can;
    const from = this.place;
    this.traveling = true;
    ui.beginTravel(zoneDef(to));
    const start = performance.now();
    let result: RideResult | 'offline' = 'offline';
    try {
      await Promise.all([loadZone(this, to, createPlaceMap(to, world.zone!.id).playerStart), new Promise((done) => this.time.delayedCall(320, done))]);
      world.packUp();
      ({ result } = await this.services.ride(to, price, by));
    } catch (e) {
      console.warn('떠나지 못했습니다', e);
    }
    if (result === 'ok') {
      play('common-travel');
      this.settleIn(from, start);
      return 'ok';
    }
    unloadZone(this, to, from);
    this.traveling = false;
    ui.endTravel(false);
    return result;
  }

  /** 옮겨 온 곳의 화면을 새로 만들고 막을 걷는다. */
  private settleIn(from: PlaceId, start: number): void {
    const { world, ui } = this;
    world.drainEvents();
    this.clearViews();
    this.zoneView.destroy();
    unloadZone(this, from, this.place);
    this.showZone();
    this.playerView.update(null);
    const { x, y } = this.playerView.sprite;
    this.cameras.main.centerOn(x, y - 46);
    loadTimes.zone = performance.now() - start;
    this.traveling = false;
    ui.endTravel();
    this.persist();
  }

  /**
   * 저장하고 캐릭터 선택 화면으로 나간다. 저장하지 못했으면 나가지 않고 false를 돌려준다.
   * force면 저장하지 못했어도 나간다. farewell이면 선택 화면에서 이제 꺼도 된다고 알린다.
   */
  async leave(force = false, farewell = false): Promise<boolean> {
    if (this.leaving || this.closing || this.traveling) return true;
    this.world.shop.refresh();
    const saved = this.saveGame.save();
    // 서버에 저장하는 동안에는 답이 올 때까지 멈춰 둔다. 그사이 얻은 것이 사라지지 않게 한다.
    this.closing = true;
    const kept = saved && (await this.saveGame.roster.flush());
    this.closing = false;
    if (!kept && !force) return false;
    this.leaving = true;
    backGuard().disarm();
    this.ui.beginLeave();
    const zone = this.place;
    // 뒤에서 불러오던 그림까지 마저 받은 뒤에 내려야 남는 것이 없다.
    await Promise.all([loadBosses(this, zone), loadSheet(this, this.weaponWanted), new Promise((done) => this.time.delayedCall(280, done))]);
    this.clearViews();
    this.playerView.destroy();
    this.zoneView.destroy();
    unloadZone(this, zone, null);
    const { gear } = classDef(this.world.player.classId).look;
    for (const key of new Set([this.weapon, this.weaponWanted])) if (key !== gear) unloadSheet(this, key);
    this.listeners.abort();
    setAmbience(null);
    audio.setBgm(null);
    const data: SelectSceneData = { account: this.account, roster: this.saveGame.roster, online: this.online, imported: 'none', farewell };
    this.scene.stop('UI');
    this.scene.start('Select', data);
    return true;
  }

  /** 저장하거나 옮기는 중이 아닌지. leave는 그런 때에 저장을 기다리지 않고 true를 돌려주므로 먼저 가려낸다 */
  private get settled(): boolean {
    return !this.leaving && !this.closing && !this.traveling;
  }

  /** 종료 확인 창에서 나간다. 저장이 끝난 것을 확인했을 때만 left이고, 그 밖에는 게임에 그대로 있다. */
  async exit(): Promise<ExitResult> {
    if (!this.settled) return 'busy';
    if (!this.saveGame.roster.persistent) return 'volatile';
    try {
      return (await this.leave(false, true)) ? 'left' : 'failed';
    } catch (e) {
      // 저장하다가 뜻밖의 오류가 나도 멈춘 채로 남지 않게 한다.
      this.closing = false;
      throw e;
    }
  }

  /** 관리자의 무공 미리 보기. 저장과 이어지지 않은 시험용 세계에서만 쓴다. null이면 끝내고 하던 게임을 잇는다 */
  previewArt(pick: ArtPick | null, cover = 0): void {
    // 막대에 가려지지 않은 자리의 가운데에 캐릭터가 오게 한다.
    const camera = this.cameras.main;
    camera.setFollowOffset(0, FOLLOW_Y - (camera.height * cover) / 2 / camera.zoom);
    if (!pick) {
      this.trial?.view.destroy();
      for (const m of this.trial?.marks ?? []) m.destroy();
      this.trial = null;
      this.rises.stop();
      return;
    }
    if (!this.settled || !this.world.player.alive) return;
    if (!this.trial) {
      const art = new ArtPreview(this.world.player);
      this.trial = { art, marks: [], view: new PlayerView(this, art.world.player, classDef(this.world.player.classId).look.sheet as ActorSheetKey, this.weapon) };
    }
    const { trial } = this;
    trial.art.play(pick.skill, pick.stage, !pick.rise);
    if (pick.rise) {
      play(RISE_SOUND[riseOf(pick.stage)]);
      this.ascend(pick.skill, pick.stage);
    }
    for (const m of trial.marks) m.destroy();
    // 허수아비가 선 자리
    trial.marks = trial.art.world.monsters.map((m) => { const at = toScreen(m.pos); return addImage(this, 'playerRing').setPosition(at.x, at.y).setDepth(-1e6 + 15).setTint(0xff7a5a); });
  }

  /** 무공의 단계가 오르는 연출. 싸움은 멈추지 않는다 */
  private ascend(id: SkillId, stage: number): void {
    this.rises.play(id, stage, () => { const { sprite } = this.trial?.view ?? this.playerView; return { x: sprite.x, y: sprite.y }; }, (shake) => this.shake(260, shake));
    this.ui.artRose(id, stage);
  }

  private clearViews(): void {
    this.previewArt(null);
    for (const v of this.monsterViews.values()) v.destroy();
    for (const views of [this.shotViews, this.dropViews]) {
      for (const img of views.values()) this.returnImage(img);
      views.clear();
    }
    this.monsterViews.clear();
    this.townView?.destroy();
    this.townView = null;
  }

  /** 저장하고 성공했는지를 돌려준다. 저장할 수 없는 환경이면 한 번만 알린다. */
  persist(): boolean {
    // 나가는 중에는 이미 저장했다. 다른 캐릭터로 바뀐 뒤에 덮어쓰지 않는다.
    if (this.leaving) return false;
    this.world.shop.refresh();
    const { persistent } = this.saveGame.roster;
    const saved = this.saveGame.save();
    if ((saved && persistent) || this.saveWarned) return saved;
    this.saveWarned = true;
    this.ui.toast(persistent ? '저장하지 못했습니다. 저장 공간을 확인해 주세요' : '이 브라우저에는 진행 상황이 저장되지 않습니다', '#ffb4a0');
    return saved;
  }

  update(_time: number, deltaMs: number): void {
    autoQuality.update(this.game, this.game.loop.rawDelta);
    const intent = this.controls.read();
    if ((this.saveTimer += deltaMs) > SAVE_INTERVAL) {
      this.saveTimer = 0;
      this.persist();
    }
    tickAmbience(deltaMs / 1000);
    if (this.paused || this.traveling || this.leaving || this.closing || this.online?.paused) return;
    const { trial } = this;
    // 미리 보는 동안 진짜 세계는 시간이 흐르지 않는다.
    if (!trial) this.world.update(deltaMs / 1000, intent);
    const world = trial?.art.world ?? this.world;
    const { classId } = world.player;
    const weapon = this.world.player.inventory.equipped.weapon;
    const chil = !!weapon && SevenBlades.worn((itemDef(weapon.itemId) as EquipmentItem).appearanceId);
    for (const e of trial ? trial.art.update(deltaMs / 1000) : world.drainEvents()) {
      if (trial && !(TRIAL_EVENTS.has(e.type) && !(e.type === 'damage' && e.target === 'player'))) continue;
      for (const cue of soundsFor(e, classId, world.bosses?.summoned, chil)) play(...cue);
      this.onWorldEvent(e);
    }
    if (classId === 'archer') this.bow.update(world);
    else this.sword.update(world, chil);
    this.updateWaiting();

    // 프레임 속도와 무관하게 같은 빠르기로 따라가도록 경과 시간으로 보간 비율을 정한다.
    const lerp = 1 - Math.exp((-CAMERA_FOLLOW_RATE * Math.min(deltaMs, 250)) / 1000);
    this.cameras.main.setLerp(lerp, lerp);

    this.updateWeapon();
    this.playerView.update(trial ? NOWHERE : null);
    trial?.view.update(null);
    const { sprite } = trial?.view ?? this.playerView;
    this.ring.setPosition(sprite.x, sprite.y).setVisible(world.player.alive);
    this.honor.update(deltaMs, world.player, sprite.x, sprite.y);
    this.aura.setVisible(world.player.shield !== null);
    if (this.aura.visible) this.aura.setPosition(sprite.x, sprite.y - 42).setDepth(sprite.y + 1).setScale(2.1 + Math.sin(_time / 180) * 0.12);
    this.showMasteryGains(deltaMs, sprite.x, sprite.y);
    const { anchor } = this.world.autoHunt;
    this.anchorMark.setVisible(anchor !== null);
    if (anchor) this.anchorMark.setPosition(toScreen(anchor).x, toScreen(anchor).y);
    this.syncMonsters();
    this.showDanger();
    this.syncShots();
    this.orbs.update(deltaMs, world);
    this.bows.update(deltaMs, world, trial?.view ?? this.playerView);
    this.syncDrops();
    this.zoneView.update(this.world.player.pos);
    if (this.scene.isActive('UI')) this.townView?.update(this.world.nearNpc, this.world.heading, this.playerView.sprite, this.ui.mapCover(this.cameras.main));
    this.effects.ambient(deltaMs, this.cameras.main.worldView, this.waterSpots);
  }

  /** 주민에게 걸어가 말을 건다. 이미 앞이면 바로 이야기하고, 길이 없으면 알린다. 갈 수 있으면 true */
  goToNpc(npc: NpcDef): boolean {
    if (this.traveling || this.leaving) return false;
    this.waiting = null;
    const result = this.world.approach(npc);
    if (result === 'blocked') this.ui.toast(`${npc.role}까지 가는 길이 없습니다`, '#ffb0a0');
    if (result === 'going' || result === 'near') this.ui.clearWindows();
    return result === 'going' || result === 'near';
  }

  /** 문을 지나 다른 구역까지 걸어간다. 걷기 시작했으면 true */
  walkTo(to: TownId): boolean {
    if (this.traveling || this.leaving) return false;
    this.waiting = null;
    const result = this.world.journey(to);
    if (result === 'blocked') this.ui.toast(`${townDef(to).name}까지 가는 길이 없습니다`, '#ffb0a0');
    if (result === 'going') this.ui.clearWindows();
    return result === 'going';
  }

  /** 도착했을 때 다른 창을 보고 있었으면 창을 닫은 뒤에 말을 건다. 그사이 자리를 떠나면 그만둔다. */
  private updateWaiting(): void {
    const npc = this.waiting;
    if (!npc) return;
    if (!this.world.inTown || this.world.heading || dist(npc.pos, this.world.player.pos) > TALK_RANGE) this.waiting = null;
    else if (!this.ui.busy) this.talkTo(npc);
  }

  /** 마을에서는 공격 단추가 가까운 주민에게 말을 거는 단추가 된다. */
  talkToNearest(): void {
    const { nearNpc } = this.world;
    if (nearNpc && !this.ui.talking && !this.paused && !this.traveling && !this.leaving) this.talkTo(nearNpc);
  }

  private talkTo(npc: NpcDef): void {
    const { player } = this.world;
    this.waiting = null;
    this.world.stay();
    player.facing = normalize({ x: npc.pos.x - player.pos.x, y: npc.pos.y - player.pos.y });
    this.ui.talkTo(npc);
  }

  /** 장착한 무기의 외형을 따른다. 그림을 받는 동안에는 이전 무기를 그대로 든다. */
  private updateWeapon(): void {
    const { inventory, classId } = this.world.player;
    const basic = classDef(classId).look.gear;
    const worn = inventory.equipped.weapon;
    const wanted: GearKey = (worn && (itemDef(worn.itemId) as EquipmentItem).appearanceId) ?? basic;
    if (wanted !== this.weaponWanted) {
      this.weaponWanted = wanted;
      void loadSheet(this, wanted);
    }
    if (this.weapon === wanted || !sheetReady(wanted)) return;
    const old = this.weapon;
    this.weapon = wanted;
    this.playerView.setGear([wanted]);
    if (old !== basic) unloadSheet(this, old);
  }

  private onWorldEvent(e: WorldEvent): void {
    const { ui } = this;
    const player = toScreen(this.world.player.pos);
    switch (e.type) {
      case 'damage': {
        const s = toScreen(e.pos);
        const hurt = e.target === 'player';
        if (settings.damageNumbers) this.floating.showNumber(s.x, s.y - 96, e.amount, hurt ? 'hurt' : e.crit ? 'crit' : 'normal');
        const d = toScreen(e.dir);
        if (hurt) this.effects.playerHurt(s.x, s.y - SHOT_HEIGHT);
        else {
          const at = [s.x, s.y - SHOT_HEIGHT + 6, s.y, Math.atan2(d.y, d.x)] as const;
          if (!this.seven.hit(at[0], at[1], at[3], e.crit) && !this.royal.hit(e.dir, this.world.player, at[0], at[1], at[3], e.crit)) this.effects.hit(at[0], at[1], at[3], e.crit);
          const quake = this.arts.hit(...at) || this.bows.hit(e.dir, ...at);
          if (quake) this.shake(110, quake);
        }
        if (hurt || e.crit) this.shake(110, hurt ? 0.004 : 0.0025);
        break;
      }
      case 'miss': {
        const s = toScreen(e.pos);
        if (settings.damageNumbers) this.floating.show(s.x, s.y - 100, e.target === 'player' ? '회피' : '빗나감', e.target === 'player' ? '#a8f0d8' : '#c9c2b2');
        break;
      }
      case 'slash': {
        const s = toScreen(e.pos);
        const d = toScreen(e.dir);
        const worn = this.world.player.inventory.equipped.weapon;
        const { weaponEffect: effect, appearanceId } = worn ? (itemDef(worn.itemId) as EquipmentItem) : { weaponEffect: null, appearanceId: null };
        const angle = Math.atan2(d.y * 2, d.x);
        const flip = this.swings++ % 2 === 1;
        // 무공은 단계의 모습을 겹치고, 실제로 닿는 검기는 전과 같은 크기로 그린다.
        const color = isSlashArt(e.skill) ? this.arts.slash({ x: s.x, y: s.y - 46, footY: s.y, angle, reach: e.reach, arc: e.arc, flip, hits: e.hits }) : undefined;
        if (color === undefined) this.arts.end();
        if (e.skill === null && SevenBlades.worn(appearanceId)) this.seven.slash({ x: s.x, y: s.y - 46, footY: s.y, angle, reach: e.reach, arc: e.arc, flip, heavy: e.heavy, hits: e.hits });
        else {
          this.seven.end();
          this.effects.slash(s.x, s.y - 46, s.y, angle, {
            reach: e.reach, arc: e.arc, heavy: e.heavy, skill: e.skill, flip, color, tint: effect ? SLASH_TINT[effect] : 0xf4f0ff,
          });
        }
        if (e.heavy && e.hits > 0) this.shake(90, 0.002);
        break;
      }
      case 'potion':
        this.floating.show(player.x, player.y - 112, `+${e.amount} ${e.stat.toUpperCase()}`, e.stat === 'hp' ? '#ffa79a' : '#9fd0ff');
        break;
      case 'potionLow':
        ui.toast(e.left === 0 ? `${withSubject(itemDef(e.itemId).name)} 떨어졌습니다` : `${withSubject(itemDef(e.itemId).name)} ${e.left}개 남았습니다`, '#ffb4a0');
        break;
      case 'absorb':
        this.effects.absorbed(player.x, player.y - SHOT_HEIGHT);
        this.bows.absorbed(player.x, player.y - SHOT_HEIGHT);
        if (settings.damageNumbers) this.floating.show(player.x, player.y - 112, `흡수 ${e.amount}`, '#8fd8ff');
        break;
      case 'poisonTick':
        if (settings.damageNumbers) this.floating.showNumber(player.x, player.y - 84, e.amount, 'poison');
        break;
      case 'bagFull':
        ui.toast('가방이 가득 찼습니다', '#ffb4a0');
        break;
      case 'orbHit': {
        const s = toScreen(e.pos);
        this.orbs.hit(s.x, s.y - SHOT_HEIGHT + 6, s.y, e.tier);
        if (ORB_LOOKS[e.tier].shake) this.shake(110, ORB_LOOKS[e.tier].shake);
        break;
      }
      case 'skillUsed': {
        const s = toScreen(e.from);
        const { skills } = (this.trial?.art.world ?? this.world).player;
        const stage = skills.artLevel(e.id) + 1;
        const color = isBowArt(e.id) ? this.bows.begin(e.id, stage, s.x, s.y, e.radius) : undefined;
        this.effects.skill(e.id, s.x, s.y, e.radius, color, color === undefined || stage < 5 ? 1 : 0.45);
        if (isSlashArt(e.id)) {
          const { effect } = SKILLS[e.id];
          this.arts.begin(e.id, stage, effect.kind === 'slash' ? Math.round(atMastery(effect.hits, skills.states[e.id].mastery)) : 1, s.x, s.y);
        }
        if (e.restored) this.floating.show(s.x, s.y - 112, `+${e.restored.amount} ${e.restored.stat.toUpperCase()}`, e.restored.stat === 'hp' ? '#ffa79a' : '#9fd0ff');
        break;
      }
      case 'weaponEffect': {
        const s = toScreen(e.pos);
        this.effects.weapon(e.id, s.x, s.y, e.radius);
        break;
      }
      case 'areaStrike': {
        const s = toScreen(e.pos);
        if (e.roar) this.effects.roar(s.x, s.y, e.radius);
        else this.effects.slam(s.x, s.y, e.radius);
        this.shake(220, e.roar ? 0.004 : 0.006);
        break;
      }
      case 'blink':
        this.effects.blink(toScreen(e.from), toScreen(e.to), 0xa8b0ff);
        break;
      case 'zoneUnlocked':
        ui.zoneUnlocked(zoneDef(e.zone));
        break;
      case 'mastery':
        this.masteryGains.set(e.id, (this.masteryGains.get(e.id) ?? 0) + e.gain);
        if (e.level === undefined) break;
        this.effects.levelUp(player.x, player.y);
        ui.toast(`${SKILLS[e.id].skillName} ${MASTERY_LEVELS[e.level].name}의 경지에 올랐습니다!`, '#ffd97c');
        break;
      case 'artStage':
        if (e.hidden) ui.toast(`${SKILLS[e.id].skillName} 숙련 ${e.stage}단계. 앞서 쌓은 수련의 힘을 그대로 씁니다`, '#ffd97c');
        else this.ascend(e.id, e.stage);
        break;
      case 'pickup':
        this.onPickup(e, player);
        break;
      case 'levelUp':
        this.effects.levelUp(player.x, player.y);
        ui.toast(`레벨 ${e.level} 달성! 남은 스텟 포인트 ${this.world.player.pointsLeft.toLocaleString()}`, '#ffd34d');
        break;
      case 'skillFailed':
        ui.toast(SKILL_FAIL[e.reason], '#c9d6e8');
        break;
      case 'playerDeath':
        ui.showDeath();
        break;
      case 'bossSpawn': {
        const s = toScreen(e.monster.pos);
        const glow = MONSTER_SHEETS[e.monster.type].glow ?? 0xffffff;
        if (this.world.bosses?.summoned) {
          this.effects.bossSummon(s.x, s.y, glow);
          if (settings.shake) this.cameras.main.flash(650, 150, 20, 20);
          ui.bossAlert(`${e.monster.def.name} 강림!`, e.omen);
          this.shake(1100, 0.007);
          break;
        }
        this.effects.bossSpawn(s.x, s.y, glow);
        ui.bossAlert(`${withSubject(e.monster.def.name)} 출현했습니다!`, e.omen);
        this.shake(700, 0.004);
        break;
      }
      case 'bossLeave':
        ui.toast(`${withSubject(e.monster.def.name)} 자취를 감췄습니다`, '#c9d6e8');
        break;
      case 'monsterDeath': {
        // 쓰러지는 동작은 ActorView가 상태를 보고 재생한다.
        const s = toScreen(e.monster.pos);
        const { soul, glow } = MONSTER_SHEETS[e.monster.type];
        this.effects.monsterDeath(s.x, s.y, soul);
        ui.did('hunt');
        if (glow === undefined) break;
        this.effects.bossDeath(s.x, s.y, glow);
        ui.bossAlert(`${e.monster.def.name} 처치!`, `경험치 ${huntExp(this.world.zone, this.world.player.level, e.monster.type).toLocaleString()}과 전리품을 얻습니다.`, false);
        this.shake(500, 0.007);
        break;
      }
      case 'talk':
        if (ui.busy) this.waiting = e.npc;
        else this.talkTo(e.npc);
        break;
      case 'errandFailed':
        ui.toast(`길이 막혀 ${e.name}까지 가지 못했습니다`, '#ffb0a0');
        break;
      case 'portal':
        void this.travel(e.to);
        break;
    }
  }

  /** 잇따라 주운 아이템의 이름이 겹치지 않게 한 줄씩 올린다 */
  private readonly pickupLine = { at: 0, n: 0 };

  private onPickup(e: Extract<WorldEvent, { type: 'pickup' }>, player: Vec2): void {
    if (e.kind === 'item') {
      const def = itemDef(e.itemId);
      const { color } = GRADES[def.grade];
      const line = this.pickupLine;
      line.n = this.time.now - line.at < 500 ? (line.n + 1) % 6 : 0;
      line.at = this.time.now;
      this.floating.show(player.x, player.y - 128 - line.n * 26, `+${def.name}`, color);
      const rank = Object.keys(GRADES).indexOf(def.grade);
      if (rank < 2 && def.type !== 'book') return;
      this.ui.lootAlert(def, e.from);
      const grand = rank >= 3;
      if (def.type === 'scroll') this.effects.rareLoot(player.x, player.y, 0xff5a3a, true);
      this.effects.rareLoot(player.x, player.y, Phaser.Display.Color.HexStringToColor(color).color, grand);
      if (def.grade === 'mythic') {
        this.cameras.main.flash(500, 255, 120, 90);
        this.effects.levelUp(player.x, player.y);
      }
      return;
    }
    if (e.kind === 'exp') this.effects.expGained(player.x, player.y);
    this.floating.show(
      player.x + (e.kind === 'gold' ? 44 : -44), player.y - 104,
      e.kind === 'gold' ? `+${e.amount}냥` : `+${e.amount} 경험치`,
      e.kind === 'gold' ? '#ffd34d' : '#a6f28a',
    );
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
    const { nearMonsters, monsterViews } = this;
    nearMonsters.length = 0;
    for (const m of this.world.monsters) {
      const { x, y } = toScreen(m.pos);
      const margin = monsterViews.has(m) ? VIEW_FAR : VIEW_NEAR;
      if (x > view.x - margin && x < view.right + margin && y > view.y - margin && y < view.bottom + margin && sheetReady(m.type)) nearMonsters.push(m);
    }
    syncViews(
      nearMonsters, monsterViews,
      (m) => new ActorView(this, m, m.type, { nameplate: nameFrame(m.type), glow: MONSTER_SHEETS[m.type].glow }),
      (v, m) => {
        if (v.update(view) !== 'strike' || !m.def.heavy || m.move.kind === 'area') return;
        const at = toScreen({ x: m.pos.x + m.facing.x * 0.9, y: m.pos.y + m.facing.y * 0.9 });
        this.effects.slam(at.x, at.y);
        this.shake(140, 0.003);
      },
      (v) => v.destroy(),
    );
  }

  /** 범위 공격을 준비하는 몬스터마다 맞을 자리를 바닥에 보여 준다. */
  private showDanger(): void {
    let used = 0;
    for (const m of this.nearMonsters) {
      const progress = m.windupProgress;
      if (m.move.kind !== 'area' || progress <= 0 || !m.alive) continue;
      const pair = (this.danger[used++] ??= [0, 1].map((i) => addImage(this, 'dangerZone').setDepth(-1e6 + 16 + i).setTint(0xff4a36)));
      const { x, y } = toScreen(m.pos);
      const { radius } = m.move;
      pair.forEach((image, i) => {
        const k = i === 0 ? 1 : progress;
        image.setVisible(true).setPosition(x, y).setDisplaySize(radius * 142 * k, radius * 71 * k).setAlpha(i === 0 ? 0.55 : 0.75);
      });
    }
    for (const pair of this.danger.slice(used)) for (const image of pair) image.setVisible(false);
  }

  private syncShots(): void {
    const { shots } = this;
    shots.length = 0;
    for (const list of [this.world.playerShots, this.world.monsterShots, this.trial?.art.world.playerShots ?? []]) for (const s of list) if (s.kind !== 'swordOrb') shots.push(s);
    syncViews(
      shots, this.shotViews,
      (shot) => {
        const kind = this.bows.shotKey(shot);
        const d = toScreen(shot.dir);
        const angle = Math.atan2(d.y, d.x);
        const at = toScreen(shot.pos);
        const royal = this.royal.launch(shot, this.world.player, at.x, at.y - SHOT_HEIGHT, angle);
        const img = this.takeImage(royal ? 'bowRoyal' : kind);
        if (shot.kind === 'arrow' || shot.kind === 'piercingArrow' || shot.kind === 'enemyArrow') img.setRotation(angle);
        if (!royal) this.effects.release(kind, at.x, at.y - SHOT_HEIGHT, angle, at.y);
        return img;
      },
      (img, shot) => {
        const { x, y } = toScreen(shot.pos);
        img.setPosition(x, y - SHOT_HEIGHT).setDepth(y + 1);
        if (shot.kind === 'shuriken') img.rotation += 0.5;
        if (!this.royal.fly(shot, x, y - SHOT_HEIGHT, y)) this.effects.trail(this.bows.shotKey(shot), x, y - SHOT_HEIGHT);
      },
      (img) => this.returnImage(img),
    );
    this.royal.settle(this.world.player);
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

const present = new Set<unknown>();

/** 모델 목록에 맞춰 View를 만들고, 갱신하고, 사라진 것은 제거한다. */
function syncViews<M, V>(
  models: readonly M[],
  views: Map<M, V>,
  create: (model: M) => V,
  update: (view: V, model: M) => void,
  remove: (view: V) => void,
): void {
  if (views.size > 0) {
    present.clear();
    for (const m of models) present.add(m);
    for (const [model, view] of views) {
      if (present.has(model)) continue;
      remove(view);
      views.delete(model);
    }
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
