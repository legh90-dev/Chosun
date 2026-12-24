import Phaser from 'phaser';
import { expToNext } from '../data/player';
import { PIERCING_SHOT } from '../data/skills';
import type { Controls } from '../systems/Controls';
import type { World } from '../systems/World';
import { ActionButton } from '../ui/ActionButton';
import { DeathOverlay } from '../ui/DeathOverlay';
import { StatBar } from '../ui/StatBar';
import { COLORS, FONT } from '../ui/theme';
import { VirtualJoystick } from '../ui/VirtualJoystick';

export interface UISceneData {
  world: World;
  controls: Controls;
}

/** 게임 화면 위에 겹쳐지는 HUD와 터치 조작 */
export class UIScene extends Phaser.Scene {
  private world!: World;
  private controls!: Controls;
  private hp!: StatBar;
  private mp!: StatBar;
  private exp!: StatBar;
  private level!: Phaser.GameObjects.Text;
  private badge!: Phaser.GameObjects.Arc;
  private gold!: Phaser.GameObjects.Text;
  private coin!: Phaser.GameObjects.Image;
  private message!: Phaser.GameObjects.Text;
  private joystick!: VirtualJoystick;
  private attackButton!: ActionButton;
  private skillButton!: ActionButton;
  private autoButton!: ActionButton;
  private death!: DeathOverlay;

  constructor() {
    super('UI');
  }

  init(data: UISceneData): void {
    this.world = data.world;
    this.controls = data.controls;
  }

  create(): void {
    const touch = this.sys.game.device.input.touch;
    const bold = { fontFamily: FONT, fontStyle: 'bold' };

    this.hp = new StatBar(this, COLORS.hp, 26, 'HP');
    this.mp = new StatBar(this, COLORS.mp, 20, 'MP');
    this.exp = new StatBar(this, COLORS.exp, 16, 'EXP');
    this.badge = this.add.circle(0, 0, 36, COLORS.ink, 0.85).setStrokeStyle(4, COLORS.frame);
    this.level = this.add.text(0, 0, '', { ...bold, fontSize: 22, color: '#ffe3a1', align: 'center' }).setOrigin(0.5);
    this.coin = this.add.image(0, 0, 'coin').setScale(1.2);
    this.gold = this.add
      .text(0, 0, '', { ...bold, fontSize: 25, color: '#ffe08a' })
      .setStroke('#17130f', 5)
      .setOrigin(1, 0.5);
    this.message = this.add.text(0, 0, '', { ...bold, fontSize: 32 }).setStroke('#17130f', 6).setOrigin(0.5).setAlpha(0);

    this.joystick = new VirtualJoystick(this, this.controls.touch.stick);
    this.attackButton = new ActionButton(this, 72, COLORS.attack, '공격', touch ? '' : 'Space');
    this.skillButton = new ActionButton(this, 50, COLORS.skill, PIERCING_SHOT.name, `MP ${PIERCING_SHOT.mpCost}`, () =>
      this.controls.pressSkill(),
    );
    this.autoButton = new ActionButton(this, 42, COLORS.auto, '자동', '', () => {
      this.world.player.autoAttack = !this.world.player.autoAttack;
    });
    this.death = new DeathOverlay(this, () => {
      this.world.revivePlayer();
      this.death.hide();
    });

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.releaseAll, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.releaseAll, this);
    });
  }

  update(): void {
    const { player } = this.world;
    this.hp.update(102, 22, 270, player.hp, player.maxHp);
    this.mp.update(102, 56, 220, player.mp, player.stats.maxMp);
    this.exp.update(4, this.scale.height - 20, this.scale.width - 8, player.exp, expToNext(player.level));
    this.level.setText(`Lv\n${player.level}`);
    this.gold.setText(`${player.gold}냥`);

    this.joystick.update();
    this.controls.touch.attack = this.attackButton.held;
    void this.skillButton.held;
    void this.autoButton.held;
    this.skillButton.setCooldown(player.skillCooldown, PIERCING_SHOT.cooldown);
    this.skillButton.setStyle(COLORS.skill, player.mp >= PIERCING_SHOT.mpCost ? 0.85 : 0.3);
    this.autoButton.setStyle(
      player.autoAttack ? COLORS.auto : COLORS.ink, player.autoAttack ? 0.9 : 0.6, player.autoAttack ? 'ON' : 'OFF',
    );
  }

  toast(message: string, color: string): void {
    this.tweens.killTweensOf(this.message);
    this.message.setText(message).setColor(color).setAlpha(1);
    this.tweens.add({ targets: this.message, alpha: 0, delay: 1100, duration: 400 });
  }

  showDeath(): void {
    this.releaseAll();
    this.death.show();
  }

  private releaseAll(): void {
    this.joystick.release();
    this.attackButton.release();
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.badge.setPosition(52, 50);
    this.level.setPosition(52, 50);
    this.coin.setPosition(width - 34, 40);
    this.gold.setPosition(width - 56, 40);
    this.message.setPosition(width / 2, height * 0.24);
    this.joystick.layout(height);
    this.attackButton.setPosition(width - 118, height - 128);
    this.skillButton.setPosition(width - 252, height - 98);
    this.autoButton.setPosition(width - 72, height - 262);
    this.death.layout(width, height);
  }
}
