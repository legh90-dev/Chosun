import Phaser from 'phaser';
import type { ImageKey } from '../assets/manifest';
import { addImage } from '../assets/textures';
import type { AutoHuntState } from '../combat/AutoHunt';
import { classDef, type PlayableClass } from '../data/classes';
import { MAX_LEVEL, expToNext } from '../data/levels';
import { VITALS } from '../data/potions';
import { GRADES, itemDef, type ItemDef } from '../data/items';
import { MONSTERS, RANK_LABEL, type MonsterType } from '../data/monsters';
import { SKILLS, SKILL_SLOTS } from '../data/skills';
import { placeOf } from '../data/gameMap';
import type { NpcDef, Place, PlaceId } from '../data/town';
import { levelGap, zoneDef, type ZoneDef } from '../data/zones';
import type { Account } from '../systems/authority';
import type { Controls } from '../systems/Controls';
import { withSubject } from '../systems/text';
import { screenPlan, uiZoom, viewSize } from '../systems/viewport';
import type { World } from '../systems/World';
import { ActionButton } from '../ui/ActionButton';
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
import { StatBar } from '../ui/StatBar';
import { BossBar } from '../ui/BossBar';
import { LootFeed } from '../ui/LootFeed';
import { COLORS, FONT } from '../ui/theme';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import type { GameScene } from './GameScene';

export interface UISceneData {
  world: World;
  account: Account;
  controls: Controls;
}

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
  private bar!: Phaser.GameObjects.Image;
  private coin!: Phaser.GameObjects.Image;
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
  private shownInTown: boolean | null = null;
  private settings!: SettingsPanel;
  private monitor!: PerfMonitor;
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
    Object.assign(this.bannerLoot, { rank: -1, until: 0 });
  }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(uiZoom(this));
    const touch = this.sys.game.device.input.touch;
    const { player } = this.world;

    this.veil = addImage(this, 'white').setOrigin(0).setDepth(-3).setVisible(false);
    this.moon = addImage(this, 'redMoon').setDepth(-2).setAlpha(0.6).setVisible(false);
    this.vignette = (['vignetteTop', 'vignetteBottom', 'vignetteLeft', 'vignetteRight'] satisfies ImageKey[]).map((k) => addImage(this, k).setOrigin(0));
    addImage(this, 'uiStatus', 214, 70);
    addImage(this, this.cls.look.portrait, 68, 68);
    this.hp = new StatBar(this, 130, 24, 268, 24, COLORS.hp, 'HP');
    this.mp = new StatBar(this, 130, 57, 268, 19, COLORS.mp, 'MP');
    this.exp = new StatBar(this, 130, 86, 268, 14, COLORS.exp, 'EXP');
    this.level = this.label(68, 114, 19, '#ffe6a6').setOrigin(0.5);
    this.miniMap = new MiniMap(this, this.world, () => this.townMap.open());
    this.zoneName = this.label(0, 0, 15, '#e8dcc0').setOrigin(0.5);
    this.expRate = this.label(0, 0, 17, '#cfc4ae').setOrigin(0.5).setName('expRate');
    this.bossBar = new BossBar(this);
    this.loot = new LootFeed(this);

    this.bar = addImage(this, 'uiBar');
    this.coin = addImage(this, 'coin').setScale(1);
    this.gold = this.label(0, 0, 22, '#ffe08a').setOrigin(0, 0.5);
    this.status = this.label(0, 0, 16, '#dfe5ee').setOrigin(1, 0.5);
    this.message = this.label(0, 0, 32, '#ffffff').setOrigin(0.5).setAlpha(0);

    this.banner = [this.label(0, 0, 40, '#ffb35c'), this.label(0, 0, 21, '#f0e4ca')].map((t) => t.setOrigin(0.5).setAlpha(0).setDepth(60));

    this.joystick = new VirtualJoystick(this, this.controls.touch.stick);
    const { basicSkill } = this.cls;
    // 짧게 두드려도 놓치지 않도록, 대화는 누르는 순간에 바로 시작한다.
    const talk = () => (this.scene.get('Game') as GameScene).talkToNearest();
    this.attackButton = new ActionButton(this, this.cls.look.attackIcon, touch ? '' : 'Space', talk);
    for (const key of ['SPACE', 'J']) this.input.keyboard?.on(`keydown-${key}`, (e: KeyboardEvent) => !e.repeat && talk());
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
    this.menu = new GameMenu(this, this.world, () => (this.scene.get('Game') as GameScene).persist(), go, (force) => (this.scene.get('Game') as GameScene).leave(force), (this.scene.get('Game') as GameScene).remote, (this.scene.get('Game') as GameScene).ranking, (this.scene.get('Game') as GameScene).storage, (this.scene.get('Game') as GameScene).town);
    this.talk = new TownDialog(this, this.world, this.menu, go, (message, color) => this.toast(message, color));
    this.townMap = new TownMap(this, this.world, (open) => {
      this.releaseAll();
      if (open) {
        this.talk.close();
        this.menu.close();
        this.potionPanel.close();
      }
      (this.scene.get('Game') as GameScene).paused = open;
    });
    const saveNow = () => (this.scene.get('Game') as GameScene).persist();
    this.potionButtons = VITALS.map((stat) => new PotionButton(this, this.world, stat, () => {
      this.world.potions.toggle(stat);
      const { on, item } = this.world.potions.config[stat];
      this.toast(on ? `${itemDef(item).name}: 자동으로 마십니다` : `${itemDef(item).name}: 자동 사용을 껐습니다`, '#c9d6e8');
      saveNow();
    }));
    this.potionSetup = new ActionButton(this, 'uiMenuSettings', '물약 설정', () => this.potionPanel.open());
    this.potionPanel = new PotionPanel(this, this.world, saveNow);
    this.settings = new SettingsPanel(this, this.world, this.account, this.monitor, (open) => {
      this.releaseAll();
      (this.scene.get('Game') as GameScene).paused = open;
    });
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
    ];
    this.points = this.label(0, 0, 17, '#ffe45c').setOrigin(0.5).setDepth(2).setName('points');
    this.showSky();
    // 게임 화면을 누르면 메뉴를 닫고 바로 조작으로 돌아간다.
    this.input.on('pointerdown', () => {
      if (this.menu.isOpen && this.menu.openedFrame !== this.game.loop.frame) this.menu.close();
      if (this.talk.isOpen && this.talk.openedFrame !== this.game.loop.frame) this.talk.close();
    });
    for (const [key, tab] of [['C', 'character'], ['T', 'skill'], ['I', 'bag'], ['P', 'shop'], ['M', 'zone'], ['L', 'rank']] as const) {
      this.input.keyboard?.on(`keydown-${key}`, () => player.alive && !this.settings.isOpen && !this.townMap.isOpen && this.menu.toggle(tab));
    }
    for (const [key, stat] of [['F', 'hp'], ['G', 'mp']] as const) this.input.keyboard?.on(`keydown-${key}`, (e: KeyboardEvent) => !e.repeat && player.alive && !this.townMap.isOpen && this.world.potions.drink(stat));
    // 마을 지도는 마을에서만 열린다.
    this.input.keyboard?.on('keydown-N', (e: KeyboardEvent) => !e.repeat && player.alive && !this.settings.isOpen && !(this.scene.get('Game') as GameScene).traveling && this.townMap.toggle());
    this.input.keyboard?.on('keydown-ESC', () => {
      this.townMap.close();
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
    this.death = new DeathOverlay(this, () => {
      this.world.revivePlayer();
      this.death.hide();
    });

    this.curtain = addImage(this, 'white').setOrigin(0).setTint(0x090f0d).setDepth(50).setAlpha(0).setVisible(false).setInteractive();

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.input.keyboard?.on('keydown-BACKTICK', () => this.monitor.toggle());
    this.game.events.on(Phaser.Core.Events.BLUR, this.releaseAll, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.releaseAll, this);
      this.scale.off(Phaser.Scale.Events.FULLSCREEN_FAILED, this.fullscreenFailed, this);
      this.menu.destroy();
      this.talk.destroy();
      this.townMap.destroy();
      if (this.monitor.shown) this.monitor.toggle();
      this.account.onChange = () => undefined;
      document.getElementById('code-dialog')?.remove();
    });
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
      // 골드가 많아 자리가 모자라면 글자를 줄인다.
      this.gold.setScale(0.5).setScale(Math.min(0.5, (0.5 * (this.status.x - this.status.displayWidth - this.gold.x - 10)) / this.gold.displayWidth));
    }
    this.miniMap.update();
    this.bossBar.update(this.world.bosses?.active ?? null);
    this.menu.update(this.time.now);
    this.talk.update();
    this.showTownButtons();

    this.joystick.update();
    this.controls.touch.attack = this.attackButton.update();
    for (const b of [this.skillButton, this.autoButton, this.potionSetup, ...this.potionButtons, ...this.slotButtons, ...this.menuButtons, ...this.topButtons]) b.update();
    const { basicSkill } = this.cls;
    this.skillButton.setCooldown(player.skillCooldown, basicSkill.cooldown);
    this.skillButton.setDimmed(player.mp < basicSkill.mpCost);
    this.slotButtons.forEach((b, i) => {
      const id = player.skills.slots[i];
      b.setImage(id ? SKILL_ICON[id] : 'skEmpty', id ? SKILLS[id].skillName : '');
      b.setCooldown(id ? player.skills.states[id].cooldownLeft : 0, id ? SKILLS[id].cooldown : 1);
      b.setDimmed(id !== null && player.mp < SKILLS[id].mpCost);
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
    this.message.setText(message).setColor(color).setAlpha(1).setScale(this.fitText(this.message));
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1100, duration: 400 });
  }

  /** 화면 위쪽에 크게 알린다. danger면 준보스의 출현이다. */
  bossAlert(title: string, note: string, danger = true): void {
    this.showBanner(title, note, danger ? '#ff9a5c' : '#ffd97c', 2600);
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

  private showBanner(title: string, note: string, color: string, hold: number): void {
    this.tweens.killTweensOf(this.banner);
    this.banner[0].setText(title).setColor(color).setScale(0.62);
    this.banner[1].setText(note).setScale(this.fitText(this.banner[1]));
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
    this.townMap.close();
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
    this.townMap.close();
    this.talk.close();
    this.menu.close();
    this.potionPanel.close();
    this.tweens.killTweensOf(this.curtain);
    this.curtain.setVisible(true);
    this.tweens.add({ targets: this.curtain, alpha: 1, duration: 240 });
  }

  endTravel(): void {
    this.miniMap.redraw();
    this.layout();
    this.showSky();
    this.tweens.killTweensOf(this.curtain);
    this.tweens.add({ targets: this.curtain, alpha: 0, duration: 380, onComplete: () => this.curtain.setVisible(false) });
    this.showPlaceName();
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
    this.cameras.main.setZoom(uiZoom(this));
    const { width, height } = viewSize(this);
    const { mode } = screenPlan(this);
    this.curtain.setDisplaySize(width, height);
    this.veil.setDisplaySize(width, height);
    this.moon.setPosition(width * 0.5, 34);
    const [edgeX, edgeY] = [width * 0.1875, height * 0.1875];
    const [top, bottom, left, right] = this.vignette;
    top.setDisplaySize(width, edgeY);
    bottom.setPosition(0, height - edgeY).setDisplaySize(width, edgeY);
    left.setPosition(0, edgeY).setDisplaySize(edgeX, height - edgeY * 2);
    right.setPosition(width - edgeX, edgeY).setDisplaySize(edgeX, height - edgeY * 2);

    // 작은 화면에서는 아래쪽 판을 없애고 이름표를 키운다.
    const small = mode !== 'wide';
    const labels = small ? 1.14 : 1;
    this.bar.setVisible(!small);
    for (const b of [this.attackButton, this.skillButton, this.autoButton, this.potionSetup, ...this.slotButtons, ...this.menuButtons, ...this.topButtons]) b.setLabelScale(labels);
    for (const b of this.potionButtons) b.setCompact(small, labels);
    if (mode === 'wide') this.layoutWide(width, height);
    else if (mode === 'phone') this.layoutPhone(width, height);
    else this.layoutTall(width, height);

    this.menu.layout();
    this.talk.layout();
    this.townMap.layout();
    for (const p of [this.settings, this.potionPanel, this.death]) p.layout(width, height);
  }

  /** PC와 태블릿의 가로 화면 */
  private layoutWide(width: number, height: number): void {
    const cx = width / 2;
    const barY = height - 44;
    this.potionButtons.forEach((b, i) => b.setPosition(cx - 112 + i * 108, height - 122));
    this.potionSetup.setPosition(cx + 98, height - 120);
    this.bar.setPosition(cx, barY);
    this.placePurse(cx - 244, cx - 224, cx + 28, barY);
    this.menuButtons.forEach((b, i) => b.setPosition(cx + 72 + i * 80, barY - 2));
    this.points.setPosition(cx + 72, barY - 22);
    this.buffs.setPosition(26, 134);
    this.placeMap(width - 116, 72);
    this.placeNotices(cx, 152, Math.max(214, height * 0.3), 176);
    this.joystick.layout(138, height - 148);
    this.placeActions(width, height, [[118, 128], [252, 98], [72, 262], [334, 160], [240, 204], [162, 252]]);
    this.topButtons.forEach((b, i) => b.setPosition(width - 264 - (this.topButtons.length - 1 - i) * 84, 44));
  }

  /** 휴대폰의 가로 화면. 골드를 체력 아래로 올리고 아래 단추를 한 줄로 모아 가운데를 비운다. */
  private layoutPhone(width: number, height: number): void {
    const cx = width / 2;
    // 조이스틱과 공격 단추들 사이
    this.placeBottomRow((226 + width - 376) / 2, height - 48);
    this.placePurse(34, 52, 312, 142);
    this.buffs.setPosition(26, 156);
    this.placeMap(width - 116, 72);
    // 가운데의 주인공을 가리지 않게 알림을 위로 붙인다.
    this.placeNotices(cx, 122, 174, 182, 2);
    // 상태 판과 미니맵 사이
    this.bossBar.setPosition((414 + width - 232) / 2, 122);
    this.joystick.layout(126, height - 124);
    this.placeActions(width, height, [[118, 128], [252, 98], [72, 262], [334, 160], [240, 204], [162, 252]]);
    this.topButtons.forEach((b, i) => b.setPosition(width - 264 - (this.topButtons.length - 1 - i) * 80, 44));
  }

  /** 세로 화면. 위에서부터 체력, 단추와 미니맵, 게임, 조작 단추, 물약과 메뉴 순서로 쌓는다. */
  private layoutTall(width: number, height: number): void {
    const cx = width / 2;
    const perRow = Math.max(3, Math.floor((width - 250) / 78));
    this.topButtons.forEach((b, i) => b.setPosition(50 + (i % perRow) * 78, 214 + Math.floor(i / perRow) * 82));
    this.placePurse(34, 52, 400, 142);
    this.buffs.setPosition(26, 156);
    this.placeMap(width - 122, 214);
    this.placeNotices(cx, 372, 430, 540, 3);
    this.placeBottomRow(cx, height - 50);
    this.joystick.layout(114, height - 214);
    this.placeActions(width, height, [[96, 196], [226, 160], [58, 438], [238, 262], [152, 324], [56, 338]]);
  }

  /** 물약 둘, 물약 설정, 메뉴 단추를 한 줄로 놓는다. */
  private placeBottomRow(cx: number, y: number): void {
    const gaps = [0, 90, 82, ...this.menuButtons.map(() => 76)];
    let x = cx - gaps.reduce((a, b) => a + b, 0) / 2;
    [...this.potionButtons, this.potionSetup, ...this.menuButtons].forEach((b, i) => {
      x += gaps[i];
      b.setPosition(x, y);
      if (i === 3) this.points.setPosition(x, y - 24);
    });
  }

  private placePurse(coinX: number, goldX: number, statusX: number, y: number): void {
    this.coin.setPosition(coinX, y);
    this.gold.setPosition(goldX, y);
    this.status.setPosition(statusX, y);
  }

  /** 미니맵과 그 아래의 이름, 경험치 배율. 마을에서는 미니맵이 커진 만큼 내려간다. */
  private placeMap(x: number, y: number): void {
    const grown = this.miniMap.halfHeight - 61;
    const [mx, my] = [x - grown * 0.6, y + grown];
    this.miniMap.setPosition(mx, my);
    this.zoneName.setPosition(mx, my + 66 + grown);
    this.expRate.setPosition(mx, my + 91 + grown);
  }

  private placeNotices(cx: number, bossY: number, bannerY: number, lootY: number, lootRows?: number): void {
    this.bossBar.setPosition(cx, bossY);
    this.banner[0].setPosition(cx, bannerY);
    this.banner[1].setPosition(cx, bannerY + 38);
    this.message.setPosition(cx, bannerY + 76); // 사냥터 이름과 추천 레벨의 바로 아래
    this.loot.setPosition(26, lootY, lootRows);
  }

  /** 공격, 기본 무공, 자동사냥, 무공 세 칸의 자리(오른쪽 아래에서부터 잰다) */
  private placeActions(width: number, height: number, spots: readonly (readonly [number, number])[]): void {
    [this.attackButton, this.skillButton, this.autoButton, ...this.slotButtons].forEach((b, i) => b.setPosition(width - spots[i][0], height - spots[i][1]));
  }
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}
