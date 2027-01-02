import Phaser from 'phaser';
import type { ImageKey } from '../assets/manifest';
import { addImage, addRect } from '../assets/textures';
import type { AutoHuntState } from '../combat/AutoHunt';
import { classDef, type PlayableClass } from '../data/classes';
import { MAX_LEVEL, expToNext } from '../data/levels';
import { VITALS } from '../data/potions';
import { GRADES, itemDef, type ItemDef } from '../data/items';
import { MONSTERS, RANK_LABEL, type MonsterType } from '../data/monsters';
import { riseOf, riseText } from '../data/mastery';
import { SKILLS, SKILL_SLOTS, type SkillId } from '../data/skills';
import { TOWN_OPEN } from '../data/features';
import { placeOf } from '../data/gameMap';
import { townDef, type NpcDef, type Place, type PlaceId } from '../data/town';
import type { RideWay } from '../systems/ride';
import { levelGap, zoneDef, type ZoneDef, type ZoneId } from '../data/zones';
import type { Account } from '../systems/authority';
import { onKey, type Controls } from '../systems/Controls';
import { actionSpots, hudConfig, hudScale, type HudItem, type Spot } from '../systems/hud';
import { dist, type Vec2 } from '../systems/math';
import { withDirection, withSubject } from '../systems/text';
import { refitCamera } from '../systems/rescale';
import { screenPlan, uiZoom, viewSize } from '../systems/viewport';
import type { World } from '../systems/World';
import { ActionButton, MIN_TOUCH } from '../ui/ActionButton';
import { ArtPreviewBar } from '../ui/ArtPreviewBar';
import { ExitDialog } from '../ui/ExitDialog';
import { HudPanel } from '../ui/HudPanel';
import { SKILL_ICON } from '../ui/icons';
import { GameMenu } from '../ui/menu/GameMenu';
import { DeathOverlay } from '../ui/DeathOverlay';
import { MiniMap } from '../ui/MiniMap';
import { PerfMonitor } from '../ui/PerfMonitor';
import { PotionButton } from '../ui/PotionButton';
import { PotionPanel } from '../ui/PotionPanel';
import { SettingsPanel } from '../ui/SettingsPanel';
import { TownDialog } from '../ui/TownDialog';
import { TownMap } from '../ui/TownMap';
import { RoutePanel } from '../ui/RoutePanel';
import { GuidePanel } from '../ui/GuidePanel';
import { FirstSteps, type StepId } from '../systems/firstSteps';
import { firstTime } from '../systems/tips';
import { StepNote } from '../ui/StepNote';
import { WorldMap } from '../ui/WorldMap';
import { StatBar } from '../ui/StatBar';
import { BossBar } from '../ui/BossBar';
import { LootFeed } from '../ui/LootFeed';
import { COLORS, FONT } from '../ui/theme';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import type { GameScene } from './GameScene';

/** 무공이 크게 오른 알림의 차례. 전설 아이템보다 앞, 유니크 아이템보다 뒤다 */
const ART_RANK = 4.5;
/** 한 줄 알림의 글자 크기(기준 단위)와, 쪽지를 비킬 때 더 줄이지 않는 크기(화면 점) */
const MESSAGE_SIZE = 32;
const MIN_MESSAGE = 15;
/** 한 줄 알림이 차지하는 높이(기준 단위) */
const LINE = 46;

export interface UISceneData {
  world: World;
  account: Account;
  controls: Controls;
}

/** 사냥터로 바로 떠나지 못한 까닭. 어느 것이든 골드는 나가지 않았다 */
const RIDE_FAIL: Partial<Record<Awaited<ReturnType<GameScene['ride']>>, string>> = {
  gold: '골드가 모자라 떠나지 못했습니다', changed: '삯이 달라졌습니다. 창을 다시 열어 확인해 주세요', closed: '아직 길이 열리지 않은 곳입니다',
  offline: '서버에 닿지 않아 떠나지 않았습니다. 골드는 그대로입니다', dead: '쓰러져 있을 때는 떠날 수 없습니다',
};

const HUNT_LABEL: Record<AutoHuntState, string> = {
  off: '사냥 OFF', search: '탐색 중', chase: '추적 중', attack: '공격 중', patrol: '순찰 중', return: '복귀 중', retreat: '후퇴 중',
};

/** 게임 화면 위에 겹쳐지는 HUD와 터치 조작. 좌표는 모두 기준 단위(높이 720)로 잡는다. */
export class UIScene extends Phaser.Scene {
  private world!: World;
  private account!: Account;
  private controls!: Controls;
  private cls!: PlayableClass;
  private vignette!: Phaser.GameObjects.Image[];
  /** 사냥터의 공기 색과 붉은 달. 조작 단추보다 아래에 깔린다 */
  private veil!: Phaser.GameObjects.Image;
  private moon!: Phaser.GameObjects.Image;
  private hp!: StatBar;
  private mp!: StatBar;
  private exp!: StatBar;
  private level!: Phaser.GameObjects.Text;
  /** 체력과 초상을 받치는 판, 초상, 휴대폰에서 판을 대신하는 옅은 바탕 */
  private plate!: Phaser.GameObjects.Image;
  private portrait!: Phaser.GameObjects.Image;
  private portraitSize = 0;
  private shade!: Phaser.GameObjects.Image;
  /** 휴대폰에서 경험치 막대 대신 읽는 비율 */
  private expShare!: Phaser.GameObjects.Text;
  /** 골드 글자의 크기와 오른쪽 끝 */
  private purse = { scale: 0.5, right: 0 };
  /** 휴대폰에서 메뉴 단추를 접고 펴는 단추 */
  private more!: ActionButton;
  private menuOpen = false;
  /** 이번에 누른 손을 떼면 메뉴 단추를 접는다 */
  private foldOnUp = false;
  private toggled = false;
  /** HUD의 비치는 정도와, 휴대폰의 간결한 배치인지 */
  private alpha = 1;
  private compact = false;
  private hudPanel!: HudPanel;
  /** 자동으로 가고 있는 주민의 이름. 누르면 그만둔다 */
  private goal!: { back: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text; x: number; y: number };
  private bar!: Phaser.GameObjects.Image;
  private coin!: Phaser.GameObjects.Image;
  private coinScale = 1;
  private gold!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private miniMap!: MiniMap;
  private bossBar!: BossBar;
  private loot!: LootFeed;
  /** 준보스 출현과 사냥터 이름처럼 크게 알리는 두 줄 */
  private banner!: Phaser.GameObjects.Text[];
  private zoneName!: Phaser.GameObjects.Text;
  /** 지금 적용되는 경험치 배율. 1배여도 늘 보인다 */
  private expRate!: Phaser.GameObjects.Text;
  private shownRate = 0;
  /** 사냥터를 옮기는 동안 화면을 덮는 막 */
  private curtain!: Phaser.GameObjects.Image;
  private joystick!: VirtualJoystick;
  private attackButton!: ActionButton;
  private skillButton!: ActionButton;
  /** 장착한 무공 세 칸 */
  private slotButtons!: ActionButton[];
  /** 오른쪽 위의 사냥터, 무공, 인벤토리, 상점 */
  private topButtons!: ActionButton[];
  /** 수벽의 남은 양과 중독 */
  private buffs!: Phaser.GameObjects.Text;
  private autoButton!: ActionButton;
  /** 아래쪽 막대 위의 HP, MP 자동 물약 */
  private potionButtons!: PotionButton[];
  private potionSetup!: ActionButton;
  private potionPanel!: PotionPanel;
  private menuButtons!: ActionButton[];
  /** 캐릭터 단추 위의 남은 스텟 포인트 */
  private points!: Phaser.GameObjects.Text;
  private menu!: GameMenu;
  private talk!: TownDialog;
  private townMap!: TownMap;
  private worldMap!: WorldMap;
  private guide!: GuidePanel;
  private routes!: RoutePanel;
  /** 처음 시작한 사람을 위한 첫걸음 안내 */
  private steps!: FirstSteps;
  private stepNote!: StepNote;
  /** 전리품 알림의 자리. 쪽지가 떠 있으면 그 아래로 내린다 */
  private lootAt: { y: number; rows?: number; note: number } = { y: 0, note: 0 };
  /** 한 줄 알림의 제자리 */
  private messageAt = { x: 0, y: 0 };
  private shownInTown: boolean | null = null;
  private settings!: SettingsPanel;
  private monitor!: PerfMonitor;
  private exit!: ExitDialog;
  /** 관리자의 무공 미리 보기 */
  private artPreview!: ArtPreviewBar;
  private death!: DeathOverlay;

  constructor() {
    super('UI');
  }

  init(data: UISceneData): void {
    this.world = data.world;
    this.account = data.account;
    this.controls = data.controls;
    this.cls = classDef(this.world.player.classId);
    this.shownRate = 0;
    this.shownInTown = null;
    this.menuOpen = this.foldOnUp = false;
    this.bannerUntil = 0;
    Object.assign(this.bannerLoot, { rank: -1, until: 0 });
  }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(uiZoom(this));
    const touch = this.sys.game.device.input.touch;
    const { player } = this.world;

    this.veil = addImage(this, 'white').setOrigin(0).setDepth(-3).setVisible(false);
    this.moon = addImage(this, 'redMoon').setDepth(-2).setAlpha(0.6).setVisible(false);
    this.vignette = (['vignetteTop', 'vignetteBottom', 'vignetteLeft', 'vignetteRight'] satisfies ImageKey[]).map((k) => addImage(this, k).setOrigin(0));
    this.shade = addRect(this, 0, 0, 10, 10, 0x0b0a10);
    this.plate = addImage(this, 'uiStatus');
    this.portrait = addImage(this, this.cls.look.portrait);
    this.portraitSize = this.portrait.displayWidth;
    this.hp = new StatBar(this, 130, 24, 268, 24, COLORS.hp, 'HP');
    this.mp = new StatBar(this, 130, 57, 268, 19, COLORS.mp, 'MP');
    this.exp = new StatBar(this, 130, 86, 268, 14, COLORS.exp, 'EXP');
    this.level = this.label(68, 114, 19, '#ffe6a6').setOrigin(0.5);
    this.expShare = this.label(0, 0, 16, '#cfe6a8').setOrigin(1, 0.5);
    this.miniMap = new MiniMap(this, this.world, TOWN_OPEN, () => (this.world.inTown ? this.townMap.open() : this.openWorld()));
    this.zoneName = this.label(0, 0, 15, '#e8dcc0').setOrigin(0.5);
    this.expRate = this.label(0, 0, 17, '#cfc4ae').setOrigin(0.5).setName('expRate');
    this.bossBar = new BossBar(this);
    this.loot = new LootFeed(this);

    this.bar = addImage(this, 'uiBar');
    this.coin = addImage(this, 'coin').setScale(1);
    this.coinScale = this.coin.scale;
    this.gold = this.label(0, 0, 22, '#ffe08a').setOrigin(0, 0.5);
    this.status = this.label(0, 0, 16, '#dfe5ee').setOrigin(1, 0.5);
    this.message = this.label(0, 0, MESSAGE_SIZE, '#ffffff').setOrigin(0.5).setAlign('center').setAlpha(0);

    this.banner = [this.label(0, 0, 40, '#ffb35c'), this.label(0, 0, 21, '#f0e4ca')].map((t) => t.setOrigin(0.5).setAlpha(0).setDepth(60));

    this.joystick = new VirtualJoystick(this, this.controls.touch.stick);
    const { basicSkill } = this.cls;
    // 짧게 두드려도 놓치지 않도록, 대화는 누르는 순간에 바로 시작한다.
    const talk = () => (this.scene.get('Game') as GameScene).talkToNearest();
    this.attackButton = new ActionButton(this, this.cls.look.attackIcon, touch ? '' : 'Space', talk);
    for (const key of ['SPACE', 'J']) onKey(this, key, talk);
    this.skillButton = new ActionButton(this, basicSkill.icon, `${basicSkill.name} MP${basicSkill.mpCost}`, () => this.controls.pressSkill());
    const { skills } = player;
    this.slotButtons = Array.from({ length: SKILL_SLOTS }, (_, i) => new ActionButton(this, 'skEmpty', '', () => {
      if (skills.slots[i]) this.controls.pressSlot(i);
      else this.menu.open('skill');
    }));
    this.buffs = this.label(26, 134, 17, '#ffe9b8');
    this.autoButton = new ActionButton(this, 'uiAutoOff', HUNT_LABEL.off, () => this.world.toggleAutoHunt());

    this.monitor = new PerfMonitor(this.game, this.world);
    const go = (to: PlaceId) => {
      this.menu.close();
      void (this.scene.get('Game') as GameScene).travel(to);
    };
    /** 삯을 내고 떠난다. 떠나지 못하면 까닭을 알린다 */
    const ride = (to: ZoneId, price: number, by: RideWay) => {
      this.menu.close();
      void (this.scene.get('Game') as GameScene).ride(to, price, by).then((result) => {
        const why = RIDE_FAIL[result];
        if (why) this.toast(why, '#ffb4a0');
      });
    };
    this.menu = new GameMenu(this, this.world, () => (this.scene.get('Game') as GameScene).persist(), go, (force) => (this.scene.get('Game') as GameScene).leave(force), (this.scene.get('Game') as GameScene).remote, (this.scene.get('Game') as GameScene).ranking, (this.scene.get('Game') as GameScene).storage, (this.scene.get('Game') as GameScene).town, () => this.worldMap.open(), (skill, stage) => {
      this.releaseAll();
      this.menu.close();
      this.artPreview.open(skill, stage);
    });
    this.artPreview = new ArtPreviewBar(this.world.player.classId, (pick) => (this.scene.get('Game') as GameScene).previewArt(pick, this.artPreview.cover), () => this.menu.openStaff());
    this.talk = new TownDialog(this, this.world, this.menu, go, (message, color) => this.toast(message, color), () => this.worldMap.open(true), (id) => {
      const npc = this.world.map.town?.npcs.find((n) => n.id === id);
      if (npc) this.goTo(npc);
    }, (by) => this.routes.open(by));
    this.menu.onRide = ride;
    const onMap = (open: boolean) => {
      this.releaseAll();
      if (open) {
        this.talk.close();
        this.menu.close();
        this.potionPanel.close();
      }
      (this.scene.get('Game') as GameScene).paused = open;
    };
    this.townMap = new TownMap(this, this.world, onMap, (npc) => this.goTo(npc), () => this.world.stay(), (to) => (this.scene.get('Game') as GameScene).walkTo(to), () => {
      this.townMap.close();
      this.worldMap.open();
    });
    this.worldMap = new WorldMap(this.world, onMap, go, ride);
    this.routes = new RoutePanel(this.world, onMap, go, ride);
    let held = false;
    this.guide = new GuidePanel(this, () => ({ classId: player.classId, town: TOWN_OPEN, online: (this.scene.get('Game') as GameScene).remote }), (open) => {
      this.releaseAll();
      const game = this.scene.get('Game') as GameScene;
      // 지도처럼 게임을 멈추는 창 위에서 열었으면 닫은 뒤에도 그대로 둔다.
      if (open) held = game.paused;
      game.paused = open || held;
    });
    this.menu.onGuide = this.worldMap.onGuide = (article) => this.openGuide(article);
    this.steps = new FirstSteps((this.scene.get('Game') as GameScene).characterId, this.world, TOWN_OPEN);
    this.stepNote = new StepNote(this.steps, touch, (step) => this.openStep(step), () => this.endSteps());
    this.guide.onSteps = () => {
      this.guide.close();
      this.steps.start();
    };
    const saveNow = () => (this.scene.get('Game') as GameScene).persist();
    this.potionButtons = VITALS.map((stat) => new PotionButton(this, this.world, stat, () => {
      this.world.potions.toggle(stat);
      const { on, item } = this.world.potions.config[stat];
      this.toast(on ? `${itemDef(item).name}: 자동으로 마십니다` : `${itemDef(item).name}: 자동 사용을 껐습니다`, '#c9d6e8');
      saveNow();
    }));
    this.potionSetup = new ActionButton(this, 'uiMenuSettings', '물약 설정', () => this.potionPanel.open());
    this.potionPanel = new PotionPanel(this, this.world, saveNow);
    const pause = (open: boolean) => {
      this.releaseAll();
      (this.scene.get('Game') as GameScene).paused = open;
    };
    // PC의 HUD는 전과 같이 둔다.
    const adjust = () => {
      this.settings.close();
      this.hudPanel.open();
    };
    this.settings = new SettingsPanel(this, this.world, this.account, this.monitor, pause, touch ? adjust : null);
    this.hudPanel = new HudPanel(this, () => this.layout(), pause);
    this.menuButtons = [
      new ActionButton(this, 'uiMenuCharacter', '캐릭터', () => this.menu.toggle('character')),
      new ActionButton(this, 'uiMenuSettings', '설정', () => this.settings.open()),
    ];
    this.topButtons = [
      ...((this.scene.get('Game') as GameScene).ranking ? [new ActionButton(this, 'uiMenuRank', '랭킹', () => this.menu.toggle('rank'))] : []),
      new ActionButton(this, 'uiMenuZone', '사냥터', () => this.menu.toggle('zone')),
      new ActionButton(this, 'uiMenuSkill', '무공', () => this.menu.toggle('skill')),
      new ActionButton(this, 'uiMenuBag', '인벤토리', () => this.menu.toggle('bag')),
      new ActionButton(this, 'uiMenuShop', '상점', () => this.menu.toggle('shop')),
      new ActionButton(this, 'uiMenuGuide', '가이드', () => this.openGuide()),
    ];
    this.more = new ActionButton(this, 'uiMenuMore', '메뉴', () => {
      this.menuOpen = !this.menuOpen;
      this.foldOnUp = false;
      this.toggled = true;
      this.layout();
    });
    const back = this.add.rectangle(0, 0, 10, 30, 0x17100d, 0.8).setStrokeStyle(1.5, 0xe2ba6c, 0.9).setVisible(false).setName('goal');
    back.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.world.stay());
    this.goal = { back, text: this.label(0, 0, 17, '#ffe9b8').setOrigin(0.5).setVisible(false), x: 0, y: 0 };
    this.points = this.label(0, 0, 17, '#ffe45c').setOrigin(0.5).setDepth(2).setName('points');
    this.showSky();
    // 게임 화면을 누르면 메뉴를 닫고 바로 조작으로 돌아간다.
    this.input.on('pointerdown', () => {
      // 펼친 메뉴 단추는 하나를 고르거나 다른 곳을 누르면 다시 접힌다.
      this.foldOnUp = this.menuOpen && !this.toggled;
      this.toggled = false;
      if (this.menu.isOpen && this.menu.openedFrame !== this.game.loop.frame) this.menu.close();
      if (this.talk.isOpen && this.talk.openedFrame !== this.game.loop.frame) this.talk.close();
    });
    for (const [key, tab] of [['C', 'character'], ['T', 'skill'], ['I', 'bag'], ['P', 'shop'], ['M', 'zone'], ['L', 'rank']] as const) {
      onKey(this, key, () => player.alive && !this.guide.isOpen && !this.settings.isOpen && !this.hudPanel.isOpen && !this.townMap.isOpen && !this.worldMap.isOpen && !this.routes.isOpen && this.menu.toggle(tab));
    }
    for (const [key, stat] of [['F', 'hp'], ['G', 'mp']] as const) onKey(this, key, () => player.alive && !this.guide.isOpen && !this.hudPanel.isOpen && !this.townMap.isOpen && !this.worldMap.isOpen && !this.routes.isOpen && this.world.potions.drink(stat));
    // 마을 지도는 마을에서만 열린다.
    onKey(this, 'N', () => player.alive && !this.guide.isOpen && !this.settings.isOpen && !this.hudPanel.isOpen && !(this.scene.get('Game') as GameScene).traveling && !this.worldMap.isOpen && !this.routes.isOpen && this.townMap.toggle());
    // 팔도 지도는 어디에서나 볼 수 있다. 떠나는 것은 역참에서만 한다.
    if (TOWN_OPEN) onKey(this, 'B', () => player.alive && !this.guide.isOpen && !this.settings.isOpen && !this.hudPanel.isOpen && !(this.scene.get('Game') as GameScene).traveling && !this.townMap.isOpen && !this.routes.isOpen && this.worldMap.toggle());
    onKey(this, 'H', () => (this.guide.isOpen ? this.guide.close() : this.openGuide()));
    onKey(this, 'ESC', () => {
      // 가이드는 다른 창 위에 뜨므로 그것만 닫는다.
      if (this.guide.isOpen) return this.guide.back();
      this.routes.close();
      this.townMap.close();
      this.worldMap.close();
      this.hudPanel.close();
      this.talk.close();
      this.menu.close();
      this.potionPanel.close();
    });
    if (this.scale.fullscreen.available) {
      this.menuButtons.push(new ActionButton(this, 'uiMenuFullscreen', '전체화면'));
      // 브라우저는 손을 떼는 순간에만 전체화면 전환을 허용한다.
      this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if ((over[0] as Phaser.GameObjects.Image | undefined)?.name === 'uiMenuFullscreen') this.scale.toggleFullscreen();
      });
      this.scale.on(Phaser.Scale.Events.FULLSCREEN_FAILED, this.fullscreenFailed, this);
    }
    this.input.on('pointerup', () => {
      if (!this.foldOnUp) return;
      this.menuOpen = this.foldOnUp = false;
      this.layout();
    });
    const game = () => this.scene.get('Game') as GameScene;
    let paused = false;
    this.exit = new ExitDialog(() => game().exit(), (open) => {
      this.releaseAll();
      // 다른 까닭으로 이미 멈춰 있었으면 닫은 뒤에도 그대로 둔다.
      if (open) paused = game().paused;
      game().paused = open || paused;
    }, game().remote);
    this.death = new DeathOverlay(this, () => {
      this.world.revivePlayer();
      this.death.hide();
    });

    this.curtain = addImage(this, 'white').setOrigin(0).setTint(0x090f0d).setDepth(50).setAlpha(0).setVisible(false).setInteractive();

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    onKey(this, 'BACKTICK', () => this.monitor.toggle());
    this.game.events.on(Phaser.Core.Events.BLUR, this.releaseAll, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.releaseAll, this);
      this.scale.off(Phaser.Scale.Events.FULLSCREEN_FAILED, this.fullscreenFailed, this);
      this.exit.destroy();
      this.artPreview.destroy();
      this.stepNote.destroy();
      this.menu.destroy();
      this.talk.destroy();
      this.townMap.destroy();
      this.worldMap.destroy();
      this.guide.destroy();
      this.routes.destroy();
      this.hudPanel.destroy();
      if (this.monitor.shown) this.monitor.toggle();
      this.account.onChange = () => undefined;
      document.getElementById('code-dialog')?.remove();
    });
  }

  /** 뒤로가기. 열린 창을 맨 위의 것부터 하나씩 닫고, 닫을 것이 없으면 종료할지 묻는다. */
  goBack(): void {
    if (this.exit.isOpen) return;
    if (this.artPreview.isOpen) return this.artPreview.close();
    const code = document.getElementById('code-dialog');
    if (code) return code.remove();
    if (this.guide.isOpen) return this.guide.back();
    if (this.worldMap.isOpen) return this.worldMap.back();
    if (this.routes.isOpen) return this.routes.back();
    for (const panel of [this.townMap, this.hudPanel, this.settings, this.potionPanel]) if (panel.isOpen) return panel.close();
    if (this.menu.back()) return;
    if (this.talk.isOpen) return this.talk.close();
    if (this.menuOpen) {
      this.menuOpen = this.foldOnUp = false;
      return this.layout();
    }
    this.exit.open();
  }

  /** 사냥터의 미니맵을 누르면 팔도 지도를 편다. 쓰러졌거나 옮기는 중이거나 다른 창이 떠 있으면 열지 않는다. */
  private openWorld(): void {
    if (!this.world.player.alive || (this.scene.get('Game') as GameScene).traveling || this.settings.isOpen || this.hudPanel.isOpen || this.exit.isOpen || this.artPreview.isOpen) return;
    this.worldMap.open();
  }

  /** 가이드는 쓰러져 있을 때에도 볼 수 있다. 옮기는 중이거나 화면을 맞추는 중에는 열지 않는다. */
  private openGuide(article?: string): void {
    if ((this.scene.get('Game') as GameScene).traveling || this.settings.isOpen || this.hudPanel.isOpen || this.exit.isOpen || this.artPreview.isOpen) return;
    this.guide.open(article);
  }

  private updateSteps(): void {
    const { traveling } = this.scene.get('Game') as GameScene;
    if (traveling) return void this.stepNote.update(false);
    if (this.menu.isOpen && this.menu.showing === 'forge' ? this.steps.mark('forge') : this.steps.watch()) this.endSteps();
    // 지역 이름이 떠 있거나, 어디로 걸어가는 중이거나, 보스와 싸울 때는 비켜 준다.
    const clear = this.time.now >= this.bannerUntil && this.banner[0].alpha === 0 && !this.world.goal && !this.world.bosses?.active && this.world.player.alive && !this.busy && !this.talk.isOpen && !this.exit.isOpen && !this.artPreview.isOpen && !(this.compact && hudConfig('phone').fold && this.menuOpen);
    if (this.stepNote.update(clear)) this.placeSteps();
  }

  /** 첫걸음 안내에 한 일을 알린다 */
  did(step: StepId): void {
    if (this.steps.mark(step)) this.endSteps();
  }

  /** 마쳤거나 그만 보기를 눌렀다 */
  private endSteps(): void {
    const over = this.steps.finished;
    this.steps.stop();
    this.toast(over ? '첫걸음을 모두 마쳤습니다' : '첫걸음은 가이드의 게임 시작에서 다시 켤 수 있습니다', '#c9e8bd');
  }

  /** 쪽지의 단추. 창을 열거나 길을 잡아 줄 뿐, 대신 해 주지는 않는다 */
  private openStep(step: StepId): void {
    if (step === 'art') return this.menu.open('skill');
    if (step === 'wear') return this.menu.open('bag');
    // 대장간이 있는 마을이면 걸어가고, 아니면 마을로 돌아가는 단추가 있는 창을 연다.
    const smith = this.world.map.town?.npcs.find((n) => n.id === 'smith');
    if (smith) this.goTo(smith);
    else this.menu.open('zone');
  }

  /** 상태 표시의 아래에 쪽지를 놓고, 전리품 알림을 그 아래로 내린다. */
  private placeSteps(): void {
    const { y, rows, note } = this.lootAt;
    const box = this.game.canvas.getBoundingClientRect();
    const k = (uiZoom(this) * box.width) / this.scale.width;
    this.stepNote.place(Math.max(8, 14 * k), note * k);
    let top = y;
    if (this.stepNote.isOpen) {
      const bottom = note + this.stepNote.height / k;
      const { mode, device } = screenPlan(this);
      top = Math.max(y, bottom + 10);
      // 휴대폰을 세우면 한 줄 알림도 쪽지의 바로 아래에 온다. 전리품은 그 줄까지 비킨다.
      if (mode === 'tall' && device === 'phone') top = Math.max(top, Math.max(this.messageAt.y, bottom + 10 + LINE / 2) + LINE / 2 + 6);
    }
    this.loot.setPosition(26, top, rows);
    this.placeMessage(k);
  }

  /**
   * 한 줄 알림을 제자리에 놓는다. 첫걸음 쪽지와 겹칠 때만 비킨다. 조금만 내려 피할 수 있으면 쪽지 아래로, 아니면 쪽지의 오른쪽으로 옮긴다.
   * k는 기준 단위 하나의 화면 점. 글이 작아지면 줄이는 대신 두 줄로 나눈다
   */
  private placeMessage(k: number): void {
    const t = this.message, { x, y } = this.messageAt;
    t.setWordWrapWidth(null).setScale(this.fitText(t)).setPosition(x, y);
    if (!this.stepNote.isOpen) return;
    const pc = screenPlan(this).device === 'pc';
    const gap = pc ? 20 : 10, top = this.lootAt.note, bottom = top + this.stepNote.height / k, right = this.stepNote.right / k;
    const tall = t.displayHeight / 2;
    if (x - t.displayWidth / 2 > right || y + tall < top || y - tall > bottom) return;
    const under = bottom + gap + tall;
    // 오른쪽 끝은 화면의 가장자리이거나, 두 줄이 되어도 닿지 않을 미니맵과 그 아래의 글이다
    const { miniMap: map } = this;
    const edges = [...[this.zoneName, this.expRate].map((v) => v.getBounds()), { top: map.y - map.halfHeight, bottom: map.y + map.halfHeight, left: map.x - map.halfWidth }].filter((b) => b.top < y + tall * 2 && b.bottom > y - tall * 2).map((b) => b.left);
    const from = right + gap, room = Math.min(viewSize(this).width - 4, ...edges) - gap - from;
    // PC는 옆이 넓다. 높이를 지키고 쪽지에 닿지 않을 만큼만 오른쪽으로 민다. 내리면 바닥의 지명과 캐릭터를 덮는다.
    if (pc && t.displayWidth <= room) return void t.setX(from + t.displayWidth / 2);
    if (under - y <= 48 || room < 200) return void t.setY(under);
    const least = Math.min(0.5, MIN_MESSAGE / (MESSAGE_SIZE * 2 * k)), scale = Math.max(least, Math.min(0.5, room / t.width));
    if (t.width * scale > room) t.setWordWrapWidth(room / scale);
    t.setScale(scale).setPosition(from + room / 2, y);
  }

  private fullscreenFailed(): void {
    this.toast('이 화면에서는 전체화면을 쓸 수 없습니다', '#c9d6e8');
  }

  /** 고해상도에서도 선명하도록 두 배로 그려 절반으로 줄인 글자 */
  private label(x: number, y: number, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color })
      .setStroke('#120d0c', 8)
      .setScale(0.5)
      .setDepth(1);
  }

  update(): void {
    const { player } = this.world;
    this.hp.update(player.hp, player.maxHp);
    this.mp.update(player.mp, player.stats.maxMp);
    if (player.level >= MAX_LEVEL) this.exp.showFull('최고 레벨');
    else this.exp.update(player.exp, expToNext(player.level));
    setText(this.zoneName, placeOf(this.world.map).name);
    const rate = this.world.expRates.final;
    if (rate !== this.shownRate) {
      this.shownRate = rate;
      this.expRate.setText(`EXP ×${rate.toFixed(1)}`).setColor(rate > 1 ? '#ffd34d' : '#cfc4ae');
    }
    setText(this.level, `Lv.${player.level}`);
    // 쓰지 않은 스텟 포인트가 있으면 캐릭터 단추에 수를 띄운다.
    const { pointsLeft } = player;
    setText(this.points, pointsLeft > 0 ? `+${pointsLeft.toLocaleString()}` : '');
    const purse = `${player.gold.toLocaleString()} 냥`;
    const power = `공격 ${Math.round(player.stats.attack)}  방어 ${Math.round(player.stats.defense)}`;
    if (this.gold.text !== purse || this.status.text !== power) {
      this.gold.setText(purse);
      this.status.setText(power);
      this.fitPurse();
    }
    setText(this.expShare, player.level >= MAX_LEVEL ? '최고 레벨' : `EXP ${Math.floor((player.exp / expToNext(player.level)) * 1000) / 10}%`);
    this.miniMap.update();
    this.bossBar.update(this.world.bosses?.active ?? null);
    this.menu.update(this.time.now);
    this.talk.update();
    this.showTownButtons();
    this.updateSteps();

    this.joystick.update();
    this.controls.touch.attack = this.attackButton.update();
    for (const b of [this.skillButton, this.autoButton, this.potionSetup, this.more, ...this.potionButtons, ...this.slotButtons, ...this.menuButtons, ...this.topButtons]) b.update();
    this.showGoal();
    const { basicSkill } = this.cls;
    this.skillButton.setCooldown(player.skillCooldown, basicSkill.cooldown);
    this.skillButton.setDimmed(player.mp < basicSkill.mpCost);
    this.slotButtons.forEach((b, i) => {
      const id = player.skills.slots[i];
      b.setImage(id ? SKILL_ICON[id] : 'skEmpty', id ? SKILLS[id].skillName : '');
      b.setCooldown(id ? player.skills.states[id].cooldownLeft : 0, id ? SKILLS[id].cooldown : 1);
      b.setDimmed(id !== null && player.mp < SKILLS[id].mpCost);
      // 휴대폰에서는 비어 있는 칸을 더 옅게 해 시야를 덜 가린다.
      b.setAlpha(this.alpha * (id || !this.compact ? 1 : 0.55));
    });
    const active: string[] = [];
    if (player.shield) active.push(`${SKILLS.waterGuard.skillName} ${Math.ceil(player.shield.amount)}`);
    if (player.slow) active.push(`둔화 ${Math.ceil(player.slow.left)}초`);
    if (player.curse) active.push(`저주 ${Math.ceil(player.curse.left)}초`);
    if (this.world.devShop.ignoreLevel) active.push('레벨 제한 무시(시험)');
    if (player.poison) active.push(`중독 ${Math.ceil(player.poison.left)}초`);
    setText(this.buffs, active.join('   '));
    this.autoButton.setImage(this.world.autoHunt.enabled ? 'uiAutoOn' : 'uiAutoOff', HUNT_LABEL[this.world.autoHunt.state]);
  }

  /** 사냥터마다 다른 안개 색과 달 */
  private showSky(): void {
    const { veil, redMoon } = placeOf(this.world.map).look;
    this.veil.setVisible(veil !== undefined);
    if (veil) this.veil.setTint(veil.color).setAlpha(veil.alpha);
    this.moon.setVisible(redMoon === true);
  }

  zoneUnlocked(zone: ZoneDef): void {
    this.loot.add(`알맞은 사냥터: ${zone.name}`, `추천 레벨 ${zone.level[0]}~${zone.level[1]}`, '#8fe8ff');
  }

  /** 좁은 화면에서 긴 알림이 잘리지 않게 줄이는 비율. 글자는 두 배로 그려 두었으므로 절반이 원래 크기다 */
  private fitText(t: Phaser.GameObjects.Text): number {
    return Math.min(0.5, (viewSize(this).width - 28) / Math.max(1, t.width));
  }

  toast(message: string, color: string): void {
    this.tweens.killTweensOf(this.message);
    this.message.setText(message).setColor(color).setAlpha(1);
    this.placeSteps();
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1100, duration: 400 });
  }

  /** 화면 위쪽에 크게 알린다. danger면 준보스의 출현이다. */
  bossAlert(title: string, note: string, danger = true): void {
    this.showBanner(title, note, danger ? '#ff9a5c' : '#ffd97c', 2600);
  }

  /** 무공의 단계가 올랐다. 보통의 오름은 한 줄로, 첫 진화와 전설의 경지는 화면 위쪽에 크게 알린다. 단추는 막지 않는다 */
  artRose(id: SkillId, stage: number): void {
    const { title, note } = riseText(SKILLS[id].skillName, id, stage);
    const rise = riseOf(stage);
    if (rise === 'step') this.toast(note ? `${title} ${note}` : title, '#ffd97c');
    else this.lootBanner(ART_RANK, title, note, rise === 'legend' ? '#ffcf5a' : '#a8dcff', rise === 'legend' ? 3400 : 2600);
  }

  /** 마을에서는 싸움 단추를 치우고, 공격 단추로 가까운 주민에게 말을 건다. */
  private showTownButtons(): void {
    const { inTown, nearNpc } = this.world;
    if (inTown !== this.shownInTown) {
      this.shownInTown = inTown;
      for (const b of [this.skillButton, this.autoButton, ...this.slotButtons]) b.setVisible(!inTown);
      this.attackButton.setImage(inTown ? 'uiTalk' : this.cls.look.attackIcon, inTown || this.sys.game.device.input.touch ? '' : 'Space');
      this.attackButton.setDimmed(false);
    }
    if (!inTown) return;
    this.attackButton.setImage('uiTalk', nearNpc ? `${nearNpc.role}와 대화`.replace(/(.)와 대화$/, (_, c: string) => `${c}${(c.charCodeAt(0) - 0xac00) % 28 > 0 ? '과' : '와'} 대화`) : '대화');
    this.attackButton.setDimmed(!nearNpc);
  }

  /** 골드가 많아 자리가 모자라면 글자를 줄인다. */
  private fitPurse(): void {
    const { scale, right } = this.purse;
    const end = this.compact ? right : this.status.x - this.status.displayWidth - 10;
    this.gold.setScale(scale).setScale(Math.min(scale, (scale * (end - this.gold.x)) / this.gold.displayWidth));
  }

  private goTo(npc: NpcDef): boolean {
    return (this.scene.get('Game') as GameScene).goToNpc(npc);
  }

  /** 가고 있는 주민의 이름과 남은 거리를 화면 위쪽에 띄운다. */
  private showGoal(): void {
    const { heading, goal, bound, player } = this.world;
    const { back, text, x, y } = this.goal;
    const on = goal !== null;
    if (back.visible !== on) {
      back.setVisible(on);
      text.setVisible(on);
    }
    if (!goal) return;
    const far = `${Math.max(1, Math.round(dist(goal.pos, player.pos)))}칸`;
    const next = bound && this.world.map.town!.gates.find((g) => g.pos === goal.pos)?.to;
    // 여러 구역을 지날 때는 먼저 닿을 구역까지의 거리를 함께 알린다.
    setText(text, heading ? `${heading.role} ${heading.name}에게 가는 중  ${far}   ✕ 취소` : `${withDirection(goal.name)} 가는 중  ${next && next !== bound ? `${townDef(next).name}까지 ` : ''}${far}   ✕ 취소`);
    text.setScale(this.fitText(text)).setPosition(x, y);
    const [w, h] = [text.displayWidth + 26, 34];
    if (back.width !== w) {
      back.setSize(w, h).setOrigin(0.5);
      back.input!.hitArea.setTo(-6, -8, w + 12, h + 16);
    }
    back.setPosition(x, y);
  }

  /** 도착해도 바로 이야기 창을 띄우면 안 되는 다른 창이 열려 있는지 */
  get busy(): boolean {
    return this.menu.isOpen || this.potionPanel.isOpen || this.settings.isOpen || this.hudPanel.isOpen || this.townMap.isOpen || this.worldMap.isOpen || this.routes.isOpen || this.guide.isOpen;
  }

  /** 주민에게 가기 시작할 때 보고 있던 창을 닫는다. 지도는 스스로 닫는다. */
  clearWindows(): void {
    this.talk.close();
    this.menu.close();
    this.potionPanel.close();
  }

  talkTo(npc: NpcDef): void {
    this.releaseAll();
    this.menu.close();
    this.potionPanel.close();
    this.talk.open(npc);
  }

  get talking(): boolean {
    return this.talk.isOpen;
  }

  /** 지금 있는 곳의 이름을 크게 띄운다. */
  showPlaceName(): void {
    const { town, zone } = this.world.map;
    if (town) this.showBanner(town.name, town.description, '#ffe9b8', 2600);
    else this.showZoneName(zone!);
    // 이 기기에서 처음 시작한 사람에게 가이드가 있는 곳을 한 번 알린다. 지역 이름이 사라지고 첫걸음 쪽지가 자리를 잡은 뒤에 띄워, 떠 있는 글이 옮겨 다니지 않게 한다.
    if (this.world.player.level === 1 && firstTime('welcome')) this.time.delayedCall(3600, () => this.toast(`처음이라면 ${this.compact ? '메뉴 안의 ' : ''}가이드에서 조작과 사냥을 볼 수 있습니다`, '#c9e8bd'));
  }

  private showZoneName(zone: ZoneDef): void {
    const { level } = this.world.player;
    const gap = levelGap(zone, level);
    this.showBanner(zone.name, `추천 레벨 ${zone.level[0]}~${zone.level[1]}${gap < 0 ? `  현재 ${level}, 전투 난이도에 주의하세요` : ''}`, '#ffe9b8', gap < 0 ? 2600 : 1700);
  }

  /** 지금 보이는 알림보다 덜 귀한 전리품은 덮어쓰지 않는다 */
  private readonly bannerLoot = { rank: -1, until: 0 };

  private lootBanner(rank: number, title: string, note: string, color: string, hold: number): void {
    if (rank < this.bannerLoot.rank && this.time.now < this.bannerLoot.until) return;
    Object.assign(this.bannerLoot, { rank, until: this.time.now + hold });
    this.showBanner(title, note, color, hold);
  }

  /** 큰 글씨가 모두 사라지는 때 */
  private bannerUntil = 0;

  private showBanner(title: string, note: string, color: string, hold: number): void {
    // 화면을 막 만든 때에는 장면의 시계가 아직 0이라 게임의 시계로 잰다
    this.bannerUntil = this.game.loop.time + hold + 700;
    this.tweens.killTweensOf(this.banner);
    this.banner[0].setText(title).setColor(color).setScale(0.62);
    // 휴대폰에서는 설명이 미니맵 아래의 지역 이름과 같은 높이에 온다. 긴 설명은 그 앞까지만 쓰도록 줄인다.
    const line = this.banner[1].setText(note);
    setText(this.zoneName, placeOf(this.world.map).name);
    const room = Math.abs(line.y - this.zoneName.y) < 30 ? (this.zoneName.getBounds().left - 14 - line.x) * 2 : Infinity;
    line.setScale(Math.min(this.fitText(line), room / Math.max(1, line.width)));
    this.tweens.add({ targets: this.banner[0], scale: this.fitText(this.banner[0]), duration: 260, ease: 'Back.easeOut' });
    for (const t of this.banner) {
      t.setAlpha(0);
      this.tweens.chain({ targets: t, tweens: [{ alpha: 1, duration: 200 }, { alpha: 0, delay: hold, duration: 500 }] });
    }
  }

  /** 귀한 아이템은 이름, 등급, 떨어뜨린 몬스터를 함께 알린다. 영웅 등급부터는 화면 위쪽에도 크게 띄운다. */
  lootAlert(def: ItemDef, from: MonsterType | null): void {
    const { name, color } = GRADES[def.grade];
    const source = from ? `${MONSTERS[from].rank === 'normal' ? '' : `${RANK_LABEL[MONSTERS[from].rank]} `}${MONSTERS[from].name}` : '';
    this.loot.add(`[${name}] ${def.name}`, source, color);
    if (def.type === 'scroll') return this.lootBanner(4, '보스소환주문서를 얻었습니다!', `${MONSTERS[def.boss].name}: ${zoneDef(def.zone).name}에서 인벤토리를 열어 사용`, '#ff8a5a', 3400);
    if (['hero', 'legend', 'unique', 'mythic'].includes(def.grade)) this.lootBanner(Object.keys(GRADES).indexOf(def.grade), `${name} ${withSubject(itemDef(def.id).name)} 나왔습니다!`, source ? `${source}에게서 얻음` : '', color, ['unique', 'mythic'].includes(def.grade) ? 3600 : 2200);
  }

  beginTravel(zone: Place): void {
    this.releaseAll();
    this.guide.close();
    this.townMap.close();
    this.worldMap.close();
    this.routes.close();
    this.hudPanel.close();
    this.talk.close();
    this.menu.close();
    this.tweens.killTweensOf(this.curtain);
    this.curtain.setVisible(true);
    this.tweens.add({ targets: this.curtain, alpha: 1, duration: 280 });
    this.showBanner(zone.name, '이동하고 있습니다', '#ffe9b8', 20000);
  }

  /** 캐릭터 선택 화면으로 나가는 동안 화면을 덮는다 */
  beginLeave(): void {
    this.releaseAll();
    this.guide.close();
    this.townMap.close();
    this.worldMap.close();
    this.routes.close();
    this.hudPanel.close();
    this.talk.close();
    this.menu.close();
    this.potionPanel.close();
    this.tweens.killTweensOf(this.curtain);
    this.curtain.setVisible(true);
    this.tweens.add({ targets: this.curtain, alpha: 1, duration: 240 });
  }

  /** moved가 거짓이면 떠나지 못하고 있던 자리로 돌아온 것이다 */
  endTravel(moved = true): void {
    this.miniMap.redraw();
    this.layout();
    this.showSky();
    this.tweens.killTweensOf(this.curtain);
    this.tweens.add({ targets: this.curtain, alpha: 0, duration: 380, onComplete: () => this.curtain.setVisible(false) });
    if (moved) return this.showPlaceName();
    this.bannerUntil = 0;
    for (const t of this.banner) {
      this.tweens.killTweensOf(t);
      t.setAlpha(0);
    }
  }

  showDeath(): void {
    this.releaseAll();
    this.menu.close();
    this.death.show();
  }

  private releaseAll(): void {
    this.joystick.release();
    this.attackButton.release();
  }

  private layout(): void {
    refitCamera(this.cameras.main, uiZoom(this), false);
    const { width, height } = viewSize(this);
    const { mode, device } = screenPlan(this);
    this.curtain.setDisplaySize(width, height);
    this.veil.setDisplaySize(width, height);
    this.moon.setPosition(width * 0.5, 34);
    const [edgeX, edgeY] = [width * 0.1875, height * 0.1875];
    const [top, bottom, left, right] = this.vignette;
    top.setDisplaySize(width, edgeY);
    bottom.setPosition(0, height - edgeY).setDisplaySize(width, edgeY);
    left.setPosition(0, edgeY).setDisplaySize(edgeX, height - edgeY * 2);
    right.setPosition(width - edgeX, edgeY).setDisplaySize(edgeX, height - edgeY * 2);

    this.sizeHud();
    if (device === 'phone' && mode === 'tall') this.layoutPhoneTall(width, height);
    else if (device === 'phone') this.layoutPhone(width, height);
    else if (mode === 'wide') this.layoutWide(width, height);
    else this.layoutTall(width, height);
    this.fitPurse();

    this.menu.layout();
    this.talk.layout();
    this.townMap.layout();
    this.worldMap.layout();
    this.guide.layout();
    this.routes.layout();
    this.hudPanel.layout();
    for (const p of [this.settings, this.potionPanel]) p.layout(width, height, device === 'phone');
    this.death.layout(width, height);
  }

  private scaleOf(item: HudItem): number {
    return hudScale(screenPlan(this).device, item);
  }

  /** 설정에서 고른 크기와 투명도를 모든 단추와 판에 입힌다. 자리는 그 뒤에 각 배치가 정한다. */
  private sizeHud(): void {
    const { mode, device, ui } = screenPlan(this);
    const { clear, fold } = hudConfig(device);
    const phone = (this.compact = device === 'phone');
    const alpha = (this.alpha = 1 - clear / 100);
    const labels = mode === 'wide' ? 1 : 1.14;
    const actions: [HudItem, ActionButton[]][] = [
      ['attack', [this.attackButton]], ['skill', [this.skillButton, ...this.slotButtons]], ['auto', [this.autoButton]],
      ['menu', [this.potionSetup, this.more, ...this.menuButtons, ...this.topButtons]],
    ];
    for (const [item, buttons] of actions) {
      for (const b of buttons) {
        b.setSize(this.scaleOf(item), ui);
        b.setAlpha(alpha);
        b.setLabelScale(labels);
      }
    }
    this.potionButtons.forEach((b, i) => {
      b.setSize(this.scaleOf(VITALS[i]), ui);
      b.setAlpha(alpha);
      b.setCompact(mode !== 'wide', labels);
    });
    this.joystick.setSize(this.scaleOf('stick'), alpha);
    this.miniMap.setSize(this.scaleOf('info') * (phone ? 0.92 : 1), alpha);
    for (const b of [this.hp, this.mp, this.exp]) b.setAlpha(alpha);
    for (const o of [this.plate, this.portrait, this.bar]) o.setAlpha(alpha);
    this.shade.setAlpha(0.42 * alpha).setVisible(phone);
    this.plate.setVisible(!phone);
    this.bar.setVisible(mode === 'wide');
    this.status.setVisible(!phone);
    this.expShare.setVisible(phone);
    this.more.setVisible(phone && fold);
    const shown = !phone || !fold || this.menuOpen;
    for (const b of [this.potionSetup, ...this.menuButtons, ...this.topButtons]) b.setVisible(shown);
  }

  /** 초상과 체력, 내력, 경험치. 왼쪽 위를 붙여 두고 k배로 그린다. */
  private placeStatus(k: number): void {
    const at = (x: number, y: number): [number, number] => [14 + (x - 14) * k, 12 + (y - 12) * k];
    this.plate.setDisplaySize(400 * k, 116 * k).setPosition(...at(214, 70));
    this.portrait.setDisplaySize(this.portraitSize * k, this.portraitSize * k).setPosition(...at(68, 68));
    this.hp.place(...at(130, 24), 268 * k, 24 * k, 17 * k);
    this.mp.place(...at(130, 57), 268 * k, 19 * k, 14 * k);
    this.exp.place(...at(130, 86), 268 * k, 14 * k, 12 * k);
    this.level.setPosition(...at(68, 114)).setScale(0.5 * k);
  }

  /** 휴대폰의 간결한 상태 표시. 판을 없애고 골드와 경험치 비율을 한 줄로 붙인다. 아래쪽 끝을 돌려준다. */
  private placeCompactStatus(k: number): number {
    const at = (x: number, y: number): [number, number] => [8 + x * k, 8 + y * k];
    this.shade.setPosition(8, 8).setDisplaySize(262 * k, 82 * k);
    this.portrait.setDisplaySize(56 * k, 56 * k).setPosition(...at(30, 30));
    this.level.setPosition(...at(30, 67)).setScale(0.46 * k);
    this.hp.place(...at(64, 7), 192 * k, 20 * k, 16 * k);
    this.mp.place(...at(64, 33), 192 * k, 15 * k, 13.5 * k);
    this.exp.place(...at(64, 54), 192 * k, 5 * k, 0);
    this.coin.setPosition(...at(72, 71)).setScale(this.coinScale * 0.62 * k);
    this.gold.setPosition(...at(84, 71));
    this.expShare.setPosition(...at(257, 71)).setScale(0.46 * k);
    this.purse = { scale: 0.41 * k, right: 8 + 176 * k };
    return 8 + 82 * k;
  }

  /** PC와 태블릿의 가로 화면 */
  private layoutWide(width: number, height: number): void {
    const barY = height - 44;
    const [menu, info, potion] = [this.scaleOf('menu'), this.scaleOf('info'), Math.max(this.scaleOf('hp'), this.scaleOf('mp'))];
    // 단추를 키워 아래쪽 판이 무공 단추에 닿으면 판을 통째로 왼쪽으로 비킨다.
    const spread = this.actionSpread();
    const cx = width / 2 - Math.max(0, width / 2 + 72 + 160 * Math.max(1, menu) + 34 * menu + 8 - (width - 252 * spread - this.skillButton.radius));
    const potionY = height - 122 - Math.max(0, potion - 1) * 46;
    this.potionButtons.forEach((b, i) => b.setPosition(cx - 112 * Math.max(1, potion) + i * 108 * Math.max(1, potion), potionY));
    this.potionSetup.setPosition(cx + 98, height - 120 - Math.max(0, menu - 1) * 46);
    this.placeStatus(info);
    this.bar.setPosition(cx, barY);
    this.placePurse(cx - 244, cx - 224, cx + 28, barY);
    this.menuButtons.forEach((b, i) => b.setPosition(cx + 72 + i * 80 * Math.max(1, menu), barY - 2));
    this.points.setPosition(cx + 72, barY - 22);
    this.buffs.setPosition(26, 12 + 122 * info);
    this.placeMap(width - 116, 72);
    this.placeNotices(width / 2, 152, Math.max(214, height * 0.3), 54 + 122 * info);
    this.joystick.layout(138, height - 148);
    this.placeActions(width, height, [[118, 128], [252, 98], [72, 262], [334, 160], [240, 204], [162, 252]]);
    const right = width - 264 - Math.max(0, info - 1) * 200;
    // 가이드는 맨 왼쪽에 붙여 전부터 있던 단추들의 자리를 지킨다.
    const row = [this.topButtons.at(-1)!, ...this.topButtons.slice(0, -1)];
    row.forEach((b, i) => b.setPosition(right - (row.length - 1 - i) * 84 * Math.max(1, menu), 44));
  }

  /** 접었다 펴는 메뉴 단추들. 왼쪽 위부터 차례로 놓는다. */
  private get foldButtons(): ActionButton[] {
    // 긴 이름끼리 이웃하지 않게 '물약 설정'의 양옆에는 짧은 이름을 둔다.
    const [character, settings, ...rest] = this.menuButtons;
    return [...this.topButtons, this.potionSetup, settings, character, ...rest];
  }

  /** 스텟 포인트의 수는 캐릭터 단추에, 접혀 있으면 메뉴 단추에 붙인다. */
  private placePoints(spots: ReadonlyMap<ActionButton, Vec2>, more: Vec2): void {
    const { x, y } = (hudConfig('phone').fold && !this.menuOpen ? null : spots.get(this.menuButtons[0])) ?? more;
    this.points.setPosition(x, y - 24);
  }

  /** 휴대폰의 가로 화면. 가운데를 비우고, 메뉴 단추는 한 단추 안에 접어 둔다. */
  private layoutPhone(width: number, height: number): void {
    const bottom = this.placeCompactStatus(this.scaleOf('info'));
    this.buffs.setPosition(14, bottom + 4);
    const mapLeft = this.placeCompactMap(width, 4);
    const step = Math.max(this.more.reach * 2 + 4, 70);
    const first = { x: mapLeft - this.more.reach - 4, y: 8 + this.more.reach };
    this.more.setPosition(first.x, first.y);
    const { fold } = hudConfig('phone');
    const left = 16 + 262 * this.scaleOf('info');
    const from = fold ? first.x - step : first.x;
    const perRow = Math.max(3, Math.floor((from + step / 2 - left) / step));
    const spots = new Map<ActionButton, Vec2>();
    this.foldButtons.forEach((b, i) => spots.set(b, { x: from - (perRow - 1 - (i % perRow)) * step, y: first.y + Math.floor(i / perRow) * (step + 12) }));
    for (const [b, { x, y }] of spots) b.setPosition(x, y);
    this.placePoints(spots, first);
    const open = !fold || this.menuOpen;
    const rows = Math.ceil(this.foldButtons.length / perRow);
    const cx = width / 2;
    // 상태 표시와 메뉴 단추 사이. 메뉴를 펼치면 그 아래로 내린다.
    const free = first.x - this.more.reach - left;
    const top = open ? first.y + rows * (step + 12) - 12 : free > 440 ? 34 : bottom + 30;
    this.placeNotices(cx, top, top + 62, bottom + 30, 3);
    if (!open && free > 440) this.bossBar.setPosition(left + free / 2, top);
    this.goal.x = open || free <= 440 ? cx : left + free / 2;
    const { radius } = this.joystick;
    this.joystick.layout(radius + 22, height - radius - 20);
    const spotsNear = this.placeCompactActions(width, height, height - this.expRate.y - 14);
    // 물약은 무공 단추의 왼쪽에 나란히 둔다.
    const [hp, mp] = this.potionButtons;
    const y = Math.max(hp.reach, mp.reach, hp.radius + 12, mp.radius + 12) + 2;
    let right = spotsNear.skill[0] + this.skillButton.reach + mp.reach + 6;
    while (spotsNear.slots.some(([sx, sy]) => Math.hypot(sx - right, sy - y) < this.slotButtons[0].reach + mp.reach + 6)) right += 2;
    mp.setPosition(width - right, height - y);
    hp.setPosition(width - right - mp.reach - hp.reach - 6, height - y);
  }

  /** 휴대폰의 세로 화면. 왼손 쪽에 조이스틱과 물약, 오른손 쪽에 싸움 단추를 모으고 나머지는 위로 올린다. */
  private layoutPhoneTall(width: number, height: number): void {
    const info = this.scaleOf('info');
    const bottom = this.placeCompactStatus(info);
    // 나란히 놓을 수 없을 만큼 키웠으면 미니맵을 체력 아래로 내린다.
    const beside = 16 + 262 * info + this.miniMap.halfWidth * 2 < width + 12;
    this.placeCompactMap(width, beside ? 4 : bottom + 6);
    const under = this.miniMap.halfHeight * 2 + (beside ? 4 : bottom + 6) + 46;
    const more = { x: this.more.reach + 8, y: bottom + this.more.reach + 6 };
    this.more.setPosition(more.x, more.y);
    const { fold } = hudConfig('phone');
    const open = !fold || this.menuOpen;
    this.buffs.setPosition(fold ? more.x + this.more.reach + 6 : 14, bottom + 6);
    const step = Math.max(this.more.reach * 2 + 4, 72);
    const perRow = Math.max(4, Math.floor((width - 16) / step));
    const from = Math.max(under, bottom + 40) + this.more.reach;
    const spots = new Map<ActionButton, Vec2>();
    this.foldButtons.forEach((b, i) => spots.set(b, { x: 8 + step / 2 + (i % perRow) * step, y: from + Math.floor(i / perRow) * (step + 12) }));
    for (const [b, { x, y }] of spots) b.setPosition(x, y);
    this.placePoints(spots, more);
    const top = open ? from + Math.ceil(this.foldButtons.length / perRow) * (step + 12) : Math.max(under, more.y + this.more.reach) + 34;
    this.placeNotices(width / 2, top, top + 62, top + 160, 3, top - 30);
    const { radius } = this.joystick;
    this.joystick.layout(radius + 20, height - radius - 22);
    const [hp, mp] = this.potionButtons;
    const spotsNear = this.placeCompactActions(width, height);
    const x = hp.reach * 2 + mp.reach + 18;
    let up = radius * 2 + 42 + Math.max(hp.reach, mp.reach);
    // 크게 키워 오른쪽의 무공 칸과 닿으면 위로 올린다.
    while (spotsNear.slots.some(([right, bottom]) => Math.hypot(width - right - x, bottom - up) < this.slotButtons[0].reach + mp.reach + 6)) up += 2;
    hp.setPosition(hp.reach + 12, height - up);
    mp.setPosition(x, height - up);
  }

  /** 태블릿의 세로 화면. 위에서부터 체력, 단추와 미니맵, 게임, 조작 단추, 물약과 메뉴 순서로 쌓는다. */
  private layoutTall(width: number, height: number): void {
    const cx = width / 2;
    const [menu, info] = [this.scaleOf('menu'), this.scaleOf('info')];
    const drop = Math.max(0, info - 1) * 130;
    const step = 78 * Math.max(1, menu);
    const perRow = Math.max(3, Math.floor((width - 250 * Math.max(1, info)) / step));
    this.placeStatus(info);
    this.topButtons.forEach((b, i) => b.setPosition(50 + (i % perRow) * step, 214 + drop + Math.floor(i / perRow) * (step + 4)));
    this.placePurse(34, 52, 400, 142 + drop);
    this.buffs.setPosition(26, 156 + drop);
    this.placeMap(width - 122, 214 + drop);
    this.placeNotices(cx, 372 + drop * 2, 430 + drop * 2, 540 + drop * 2, 3);
    this.placeBottomRow(cx, height - Math.max(50, this.potionButtons[0].radius + 8, this.potionButtons[1].radius + 8));
    this.joystick.layout(114, height - 214);
    this.placeActions(width, height, [[96, 196], [226, 160], [58, 438], [238, 262], [152, 324], [56, 338]], 100);
  }

  /** 물약 둘, 물약 설정, 메뉴 단추를 한 줄로 놓는다. */
  private placeBottomRow(cx: number, y: number): void {
    const menu = Math.max(1, this.scaleOf('menu'));
    const potion = Math.max(1, this.scaleOf('hp'), this.scaleOf('mp'));
    const gaps = [0, 90 * potion, 82 * Math.max(menu, potion), ...this.menuButtons.map(() => 76 * menu)];
    let x = cx - gaps.reduce((a, b) => a + b, 0) / 2;
    [...this.potionButtons, this.potionSetup, ...this.menuButtons].forEach((b, i) => {
      x += gaps[i];
      b.setPosition(x, y);
      if (i === 3) this.points.setPosition(x, y - 24);
    });
  }

  private placePurse(coinX: number, goldX: number, statusX: number, y: number): void {
    this.coin.setPosition(coinX, y).setScale(this.coinScale);
    this.gold.setPosition(goldX, y);
    this.status.setPosition(statusX, y);
    this.purse = { scale: 0.5, right: 0 };
  }

  /** 미니맵과 그 아래의 글자가 차지한 자리를 세계 좌표로 바꾼다. */
  mapCover(world: Phaser.Cameras.Scene2D.Camera): Phaser.Geom.Rectangle {
    const { x, y, halfWidth, halfHeight } = this.miniMap;
    const k = world.worldView.width / viewSize(this).width;
    const bottom = this.expRate.getBounds().bottom;
    return new Phaser.Geom.Rectangle(world.worldView.x + (x - halfWidth) * k, world.worldView.y + (y - halfHeight) * k, halfWidth * 2 * k, (bottom - y + halfHeight) * k);
  }

  /** 미니맵과 그 아래의 이름, 경험치 배율. 마을에서는 미니맵이 커진 만큼 내려간다. */
  private placeMap(x: number, y: number): void {
    const { width } = viewSize(this);
    const grown = this.miniMap.halfHeight - 61;
    const [mx, my] = [Math.min(x - grown * 0.6, width - this.miniMap.halfWidth + 3), y + grown];
    this.miniMap.setPosition(mx, my);
    this.zoneName.setPosition(mx, my + 66 + grown).setScale(0.5);
    this.expRate.setPosition(mx, my + 91 + grown).setScale(0.5);
  }

  /** 휴대폰의 미니맵. 오른쪽 위 구석에 붙이고 왼쪽 끝의 자리를 돌려준다. */
  private placeCompactMap(width: number, top: number): number {
    const { halfWidth, halfHeight } = this.miniMap;
    const [mx, my] = [width - halfWidth - 4, top + halfHeight];
    this.miniMap.setPosition(mx, my);
    this.zoneName.setPosition(mx, my + halfHeight + 5);
    this.expRate.setPosition(mx, my + halfHeight + 28).setScale(0.44);
    return mx - halfWidth;
  }

  /** noteY는 첫걸음 쪽지의 위쪽. 적지 않으면 전리품 알림의 자리다 */
  private placeNotices(cx: number, bossY: number, bannerY: number, lootY: number, lootRows?: number, noteY = lootY): void {
    this.bossBar.setPosition(cx, bossY);
    Object.assign(this.goal, { x: cx, y: bossY }); // 준보스가 없는 마을에서만 쓴다
    this.banner[0].setPosition(cx, bannerY);
    this.banner[1].setPosition(cx, bannerY + 38);
    this.messageAt = { x: cx, y: bannerY + 76 }; // 사냥터 이름과 추천 레벨의 바로 아래
    this.lootAt = { y: lootY, rows: lootRows, note: noteY };
    this.placeSteps();
  }

  /** 단추의 크기에 맞춰 싸움 단추 사이를 벌리는 비율 */
  private actionSpread(): number {
    // 가장 가까운 두 무공 칸의 누르는 자리가 겹치지 않을 만큼은 띄운다.
    return Math.max(this.scaleOf('attack'), this.scaleOf('skill'), this.scaleOf('auto'), this.sys.game.device.input.touch ? MIN_TOUCH / screenPlan(this).ui / 91 : 0);
  }

  /** 공격, 기본 무공, 자동사냥, 무공 세 칸의 자리(오른쪽 아래에서부터 잰다). 크기를 바꾸면 사이도 같은 비율로 벌리거나 좁힌다. */
  private placeActions(width: number, height: number, spots: readonly (readonly [number, number])[], raised = 0): void {
    const k = this.actionSpread();
    [this.attackButton, this.skillButton, this.autoButton, ...this.slotButtons].forEach((b, i) => b.setPosition(width - spots[i][0] * k, height - raised - (spots[i][1] - raised) * k));
  }

  /** 휴대폰에서는 공격 단추를 구석에 두고 나머지를 바짝 두른다. */
  private placeCompactActions(width: number, height: number, maxTop?: number): ReturnType<typeof actionSpots> {
    const spots = actionSpots({ attack: this.attackButton.reach, skill: this.skillButton.reach, slot: this.slotButtons[0].reach, auto: this.autoButton.reach }, maxTop);
    const put = (b: ActionButton, [right, bottom]: Spot) => b.setPosition(width - right, height - bottom);
    put(this.attackButton, spots.attack);
    put(this.skillButton, spots.skill);
    put(this.autoButton, spots.auto);
    this.slotButtons.forEach((b, i) => put(b, spots.slots[i]));
    return spots;
  }
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}
