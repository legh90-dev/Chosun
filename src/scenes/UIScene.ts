import Phaser from 'phaser';
import type { ImageKey } from '../assets/manifest';
import { addImage } from '../assets/textures';
import type { AutoHuntState } from '../combat/AutoHunt';
import { expToNext } from '../data/player';
import { PIERCING_SHOT } from '../data/skills';
import type { Controls } from '../systems/Controls';
import { viewport, viewSize } from '../systems/viewport';
import type { World } from '../systems/World';
import { ActionButton } from '../ui/ActionButton';
import { CharacterPanel } from '../ui/CharacterPanel';
import { DeathOverlay } from '../ui/DeathOverlay';
import { MiniMap } from '../ui/MiniMap';
import { PerfMonitor } from '../ui/PerfMonitor';
import { SettingsPanel } from '../ui/SettingsPanel';
import { StatBar } from '../ui/StatBar';
import { COLORS, FONT } from '../ui/theme';
import { VirtualJoystick } from '../ui/VirtualJoystick';
import type { GameScene } from './GameScene';

export interface UISceneData {
  world: World;
  controls: Controls;
}

const HUNT_LABEL: Record<AutoHuntState, string> = {
  off: '사냥 OFF', search: '탐색 중', chase: '추적 중', attack: '공격 중', patrol: '순찰 중', return: '복귀 중',
};

/** 게임 화면 위에 겹쳐지는 HUD와 터치 조작. 좌표는 모두 기준 단위(높이 720)로 잡는다. */
export class UIScene extends Phaser.Scene {
  private world!: World;
  private controls!: Controls;
  private vignette!: Phaser.GameObjects.Image[];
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
  private joystick!: VirtualJoystick;
  private attackButton!: ActionButton;
  private skillButton!: ActionButton;
  private autoButton!: ActionButton;
  private menuButtons!: ActionButton[];
  private character!: CharacterPanel;
  private settings!: SettingsPanel;
  private monitor!: PerfMonitor;
  private death!: DeathOverlay;

  constructor() {
    super('UI');
  }

  init(data: UISceneData): void {
    this.world = data.world;
    this.controls = data.controls;
  }

  create(): void {
    this.cameras.main.setOrigin(0).setZoom(viewport.scale);
    const touch = this.sys.game.device.input.touch;
    const { player } = this.world;

    this.vignette = (['vignetteTop', 'vignetteBottom', 'vignetteLeft', 'vignetteRight'] satisfies ImageKey[]).map((k) => addImage(this, k).setOrigin(0));
    addImage(this, 'uiStatus', 214, 70);
    addImage(this, 'uiPortrait', 68, 68);
    this.hp = new StatBar(this, 130, 24, 268, 24, COLORS.hp, 'HP');
    this.mp = new StatBar(this, 130, 57, 268, 19, COLORS.mp, 'MP');
    this.exp = new StatBar(this, 130, 86, 268, 14, COLORS.exp, 'EXP');
    this.level = this.label(68, 114, 19, '#ffe6a6').setOrigin(0.5);
    this.miniMap = new MiniMap(this, this.world);

    this.bar = addImage(this, 'uiBar');
    this.coin = addImage(this, 'coin').setScale(1);
    this.gold = this.label(0, 0, 22, '#ffe08a').setOrigin(0, 0.5);
    this.status = this.label(0, 0, 17, '#dfe5ee').setOrigin(0, 0.5);
    this.message = this.label(0, 0, 32, '#ffffff').setOrigin(0.5).setAlpha(0);

    this.joystick = new VirtualJoystick(this, this.controls.touch.stick);
    this.attackButton = new ActionButton(this, 'uiAttack', touch ? '' : 'Space');
    this.skillButton = new ActionButton(this, 'uiSkill', `${PIERCING_SHOT.name} MP${PIERCING_SHOT.mpCost}`, () => this.controls.pressSkill());
    this.autoButton = new ActionButton(this, 'uiAutoOff', HUNT_LABEL.off, () => this.world.toggleAutoHunt());

    this.monitor = new PerfMonitor(this.game, this.world);
    this.character = new CharacterPanel(this, player);
    this.settings = new SettingsPanel(this, this.world, this.monitor, (open) => {
      this.releaseAll();
      (this.scene.get('Game') as GameScene).paused = open;
    });
    this.menuButtons = [
      new ActionButton(this, 'uiMenuCharacter', '캐릭터', () => this.character.open()),
      new ActionButton(this, 'uiMenuSettings', '설정', () => this.settings.open()),
    ];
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
    setText(this.level, `Lv.${player.level}`);
    setText(this.gold, `${player.gold.toLocaleString()} 냥`);
    setText(this.status, `공격 ${player.stats.attack}   방어 ${player.stats.defense}`);
    this.miniMap.update();
    this.character.update();

    this.joystick.update();
    this.controls.touch.attack = this.attackButton.update();
    for (const b of [this.skillButton, this.autoButton, ...this.menuButtons]) b.update();
    this.skillButton.setCooldown(player.skillCooldown, PIERCING_SHOT.cooldown);
    this.skillButton.setDimmed(player.mp < PIERCING_SHOT.mpCost);
    this.autoButton.setImage(this.world.autoHunt.enabled ? 'uiAutoOn' : 'uiAutoOff', HUNT_LABEL[this.world.autoHunt.state]);
  }

  toast(message: string, color: string): void {
    this.tweens.killTweensOf(this.message);
    this.message.setText(message).setColor(color).setAlpha(1);
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1100, duration: 400 });
  }

  showDeath(): void {
    this.releaseAll();
    this.character.close();
    this.death.show();
  }

  private releaseAll(): void {
    this.joystick.release();
    this.attackButton.release();
  }

  private layout(): void {
    const { width, height } = viewSize(this);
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
    this.status.setPosition(cx - 108, barY);
    this.menuButtons.forEach((b, i) => b.setPosition(cx + 72 + i * 80, barY - 2));
    this.message.setPosition(cx, height * 0.24);
    this.joystick.layout(height);
    this.attackButton.setPosition(width - 118, height - 128);
    this.skillButton.setPosition(width - 252, height - 98);
    this.autoButton.setPosition(width - 72, height - 262);
    for (const p of [this.character, this.settings, this.death]) p.layout(width, height);
  }
}

function setText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text !== value) target.setText(value);
}
