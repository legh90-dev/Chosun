import Phaser from 'phaser';
import type { ImageKey } from '../assets/manifest';
import { addImage } from '../assets/textures';
import type { AutoHuntState } from '../combat/AutoHunt';
import { expToNext } from '../data/player';
import { GRADES, itemDef, type ItemDef } from '../data/items';
import { MONSTERS, RANK_LABEL, type MonsterType } from '../data/monsters';
import { PIERCING_SHOT, SKILLS, SKILL_SLOTS } from '../data/skills';
import { levelGap, zoneDef, type ZoneDef } from '../data/zones';
import type { Account } from '../systems/authority';
import type { Controls } from '../systems/Controls';
import { withSubject } from '../systems/text';
import { uiZoom, viewSize } from '../systems/viewport';
import type { World } from '../systems/World';
import { ActionButton } from '../ui/ActionButton';
import { SKILL_ICON } from '../ui/icons';
import { GameMenu } from '../ui/menu/GameMenu';
import { DeathOverlay } from '../ui/DeathOverlay';
import { MiniMap } from '../ui/MiniMap';
import { PerfMonitor } from '../ui/PerfMonitor';
import { SettingsPanel } from '../ui/SettingsPanel';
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
  private menuButtons!: ActionButton[];
  private menu!: GameMenu;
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
  }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(uiZoom(this));
    const touch = this.sys.game.device.input.touch;
    const { player } = this.world;

    this.veil = addImage(this, 'white').setOrigin(0).setDepth(-3).setVisible(false);
    this.moon = addImage(this, 'redMoon').setDepth(-2).setAlpha(0.6).setVisible(false);
    this.vignette = (['vignetteTop', 'vignetteBottom', 'vignetteLeft', 'vignetteRight'] satisfies ImageKey[]).map((k) => addImage(this, k).setOrigin(0));
    addImage(this, 'uiStatus', 214, 70);
    addImage(this, 'uiPortrait', 68, 68);
    this.hp = new StatBar(this, 130, 24, 268, 24, COLORS.hp, 'HP');
    this.mp = new StatBar(this, 130, 57, 268, 19, COLORS.mp, 'MP');
    this.exp = new StatBar(this, 130, 86, 268, 14, COLORS.exp, 'EXP');
    this.level = this.label(68, 114, 19, '#ffe6a6').setOrigin(0.5);
    this.miniMap = new MiniMap(this, this.world);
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
    this.attackButton = new ActionButton(this, 'uiAttack', touch ? '' : 'Space');
    this.skillButton = new ActionButton(this, 'uiSkill', `${PIERCING_SHOT.name} MP${PIERCING_SHOT.mpCost}`, () => this.controls.pressSkill());
    const { skills } = player;
    this.slotButtons = Array.from({ length: SKILL_SLOTS }, (_, i) => new ActionButton(this, 'skEmpty', '', () => {
      if (skills.slots[i]) this.controls.pressSlot(i);
      else this.menu.open('skill');
    }));
    this.buffs = this.label(26, 134, 17, '#ffe9b8');
    this.autoButton = new ActionButton(this, 'uiAutoOff', HUNT_LABEL.off, () => this.world.toggleAutoHunt());

    this.monitor = new PerfMonitor(this.game, this.world);
    this.menu = new GameMenu(this, this.world, () => (this.scene.get('Game') as GameScene).persist(), (to) => {
      this.menu.close();
      void (this.scene.get('Game') as GameScene).travel(to);
    });
    this.settings = new SettingsPanel(this, this.world, this.account, this.monitor, (open) => {
      this.releaseAll();
      (this.scene.get('Game') as GameScene).paused = open;
    });
    this.menuButtons = [
      new ActionButton(this, 'uiMenuCharacter', '캐릭터', () => this.menu.toggle('character')),
      new ActionButton(this, 'uiMenuSettings', '설정', () => this.settings.open()),
    ];
    this.topButtons = [
      new ActionButton(this, 'uiMenuZone', '사냥터', () => this.menu.toggle('zone')),
      new ActionButton(this, 'uiMenuSkill', '무공', () => this.menu.toggle('skill')),
      new ActionButton(this, 'uiMenuBag', '인벤토리', () => this.menu.toggle('bag')),
      new ActionButton(this, 'uiMenuShop', '상점', () => this.menu.toggle('shop')),
    ];
    this.showSky();
    // 게임 화면을 누르면 메뉴를 닫고 바로 조작으로 돌아간다.
    this.input.on('pointerdown', () => {
      if (this.menu.isOpen && this.menu.openedFrame !== this.game.loop.frame) this.menu.close();
    });
    for (const [key, tab] of [['C', 'character'], ['T', 'skill'], ['I', 'bag'], ['P', 'shop'], ['M', 'zone']] as const) {
      this.input.keyboard?.on(`keydown-${key}`, () => player.alive && !this.settings.isOpen && this.menu.toggle(tab));
    }
    this.input.keyboard?.on('keydown-ESC', () => this.menu.close());
    if (this.scale.fullscreen.available) {
      this.menuButtons.push(new ActionButton(this, 'uiMenuFullscreen', '전체화면'));
      // 브라우저는 손을 떼는 순간에만 전체화면 전환을 허용한다.
      this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if ((over[0] as Phaser.GameObjects.Image | undefined)?.name === 'uiMenuFullscreen') this.scale.toggleFullscreen();
      });
      this.scale.on(Phaser.Scale.Events.FULLSCREEN_FAILED, () => this.toast('이 화면에서는 전체화면을 쓸 수 없습니다', '#c9d6e8'), this);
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
    });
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
    this.exp.update(player.exp, expToNext(player.level));
    setText(this.zoneName, this.world.zone!.name);
    const rate = this.world.expRates.final;
    if (rate !== this.shownRate) {
      this.shownRate = rate;
      this.expRate.setText(`EXP ×${rate.toFixed(1)}`).setColor(rate > 1 ? '#ffd34d' : '#cfc4ae');
    }
    setText(this.level, `Lv.${player.level}`);
    setText(this.gold, `${player.gold.toLocaleString()} 냥`);
    setText(this.status, `공격 ${Math.round(player.stats.attack)}  방어 ${Math.round(player.stats.defense)}`);
    this.miniMap.update();
    this.bossBar.update(this.world.bosses?.active ?? null);
    this.menu.update(this.time.now);

    this.joystick.update();
    this.controls.touch.attack = this.attackButton.update();
    for (const b of [this.skillButton, this.autoButton, ...this.slotButtons, ...this.menuButtons, ...this.topButtons]) b.update();
    this.skillButton.setCooldown(player.skillCooldown, PIERCING_SHOT.cooldown);
    this.skillButton.setDimmed(player.mp < PIERCING_SHOT.mpCost);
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
    const { veil, redMoon } = this.world.zone!.look;
    this.veil.setVisible(veil !== undefined);
    if (veil) this.veil.setTint(veil.color).setAlpha(veil.alpha);
    this.moon.setVisible(redMoon === true);
  }

  zoneUnlocked(zone: ZoneDef): void {
    this.loot.add(`알맞은 사냥터: ${zone.name}`, `추천 레벨 ${zone.level[0]}~${zone.level[1]}`, '#8fe8ff');
  }

  toast(message: string, color: string): void {
    this.tweens.killTweensOf(this.message);
    this.message.setText(message).setColor(color).setAlpha(1);
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1100, duration: 400 });
  }

  /** 화면 위쪽에 크게 알린다. danger면 준보스의 출현이다. */
  bossAlert(title: string, note: string, danger = true): void {
    this.showBanner(title, note, danger ? '#ff9a5c' : '#ffd97c', 2600);
  }

  showZoneName(zone: ZoneDef): void {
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
    this.banner[1].setText(note);
    this.tweens.add({ targets: this.banner[0], scale: 0.5, duration: 260, ease: 'Back.easeOut' });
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

  beginTravel(zone: ZoneDef): void {
    this.releaseAll();
    this.menu.close();
    this.tweens.killTweensOf(this.curtain);
    this.curtain.setVisible(true);
    this.tweens.add({ targets: this.curtain, alpha: 1, duration: 280 });
    this.showBanner(zone.name, '이동하고 있습니다', '#ffe9b8', 20000);
  }

  endTravel(zone: ZoneDef): void {
    this.miniMap.redraw();
    this.showSky();
    this.tweens.killTweensOf(this.curtain);
    this.tweens.add({ targets: this.curtain, alpha: 0, duration: 380, onComplete: () => this.curtain.setVisible(false) });
    this.showZoneName(zone);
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
    this.curtain.setDisplaySize(width, height);
    this.veil.setDisplaySize(width, height);
    this.moon.setPosition(width * 0.5, 34);
    const cx = width / 2;
    const barY = height - 44;
    const [edgeX, edgeY] = [width * 0.1875, height * 0.1875];
    const [top, bottom, left, right] = this.vignette;
    top.setDisplaySize(width, edgeY);
    bottom.setPosition(0, height - edgeY).setDisplaySize(width, edgeY);
    left.setPosition(0, edgeY).setDisplaySize(edgeX, height - edgeY * 2);
    right.setPosition(width - edgeX, edgeY).setDisplaySize(edgeX, height - edgeY * 2);
    this.miniMap.setPosition(width - 116, 72);
    this.bar.setPosition(cx, barY);
    this.coin.setPosition(cx - 244, barY);
    this.gold.setPosition(cx - 224, barY);
    this.status.setPosition(cx + 28, barY);
    this.menuButtons.forEach((b, i) => b.setPosition(cx + 72 + i * 80, barY - 2));
    this.zoneName.setPosition(width - 116, 138);
    this.expRate.setPosition(width - 116, 163);
    this.bossBar.setPosition(cx, 152);
    this.message.setPosition(cx, Math.max(218, height * 0.32));
    this.banner[0].setPosition(cx, Math.max(214, height * 0.3));
    this.banner[1].setPosition(cx, Math.max(214, height * 0.3) + 38);
    this.loot.setPosition(26, 176);
    this.joystick.layout(height);
    this.attackButton.setPosition(width - 118, height - 128);
    this.skillButton.setPosition(width - 252, height - 98);
    this.autoButton.setPosition(width - 72, height - 262);
    [[334, 160], [240, 204], [162, 252]].forEach(([dx, dy], i) => this.slotButtons[i].setPosition(width - dx, height - dy));
    this.topButtons.forEach((b, i) => b.setPosition(width - 516 + i * 84, 44));
    this.menu.layout();
    for (const p of [this.settings, this.death]) p.layout(width, height);
  }
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}
