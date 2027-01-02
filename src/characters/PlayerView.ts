import type Phaser from 'phaser';
import shifts from '../assets/swordsmanShift.json';
import type { ActorSheetKey, GearKey, PartKey } from '../assets/manifest';
import { FOOT_X, FOOT_Y, FRAME, SLOTS, SLOTS_PER_DIR } from '../assets/sheetLayout';
import { isPlaceholder, sheetReady, sheetRef } from '../assets/textures';
import { classDef } from '../data/classes';
import { groundToDir8, type Dir8 } from '../systems/iso';
import type { ActorAnim } from './Actor';
import { ActorView } from './ActorView';
import { gaitPose, turnToward } from './gait';
import type { Player } from './Player';

/** 돌아설 때 45도를 도는 데 걸리는 시간(ms). 뒤로 도는 데 0.1초 남짓이다 */
const TURN_MS = 28;

/**
 * 플레이어의 그림. 몬스터와 달리 재생 속도를 정해 두지 않고, 실제로 나아간 거리만큼 발을 옮긴다.
 * 움직이며 공격할 때는 겨눈 쪽을 보는 윗몸과 움직이는 쪽으로 달리는 다리를 겹쳐 그린다.
 */
export class PlayerView extends ActorView {
  private readonly legs: Phaser.GameObjects.Image;
  private readonly parts: { upper: PartKey; legs: PartKey };
  private dir: Dir8;
  private turnedAt = 0;
  private attackAt = 0;
  private serial: number;
  private shown: ActorAnim | null = null;
  /** 온몸 시트에서 지금 보이는 칸. 장비가 이 칸을 따른다 */
  private index = 0;
  private frameKey = '';

  constructor(scene: Phaser.Scene, private readonly player: Player, private readonly bodySheet: ActorSheetKey, gear: GearKey) {
    super(scene, player, bodySheet, { gear: [gear], manual: true });
    const { upper, legs } = classDef(player.classId).look;
    this.parts = { upper, legs };
    this.dir = groundToDir8(player.facing);
    this.serial = player.animSerial;
    this.legs = this.fit(scene.add.image(0, 0, ...sheetRef(bodySheet, 0))).setVisible(false);
    this.addPart(this.legs);
    this.update(null);
  }

  protected override get gearIndex(): number | null {
    return this.index;
  }

  protected override playAnimation(): ActorAnim | null {
    // 부모의 생성자가 먼저 한 번 부른다.
    if (!this.legs) return null;
    const { player, sprite, legs } = this;
    const { now } = this.scene.time;
    const { anim, gait } = player;
    if (player.animSerial !== this.serial) {
      this.serial = player.animSerial;
      this.attackAt = now;
    }
    const attacking = anim === 'shoot' || anim === 'skill';
    const wanted = groundToDir8(player.facing);
    // 공격은 겨눈 쪽을 바로 보고, 달리다 방향을 바꿀 때만 짧게 돌아선다.
    if (attacking || anim === 'death') this.dir = wanted;
    else if (this.dir !== wanted && now - this.turnedAt >= TURN_MS) {
      this.dir = turnToward(this.dir, wanted);
      this.turnedAt = now;
    }

    const pose = gaitPose(gait, player.dashing, attacking ? player.facing : null);
    const split = attacking && pose.legs !== null && sheetReady(this.parts.legs) && sheetReady(this.parts.upper) && !isPlaceholder(this.parts.legs);
    const elapsed = now - (attacking ? this.attackAt : 0);
    let slot: number;
    if (attacking) {
      const spec = anim === 'skill' ? SLOTS.skill : SLOTS.attack;
      slot = spec.from + Math.min(spec.count - 1, Math.floor((elapsed / (classDef(player.classId).attackTime * 1000)) * spec.count));
    } else if (anim === 'walk') slot = pose.step === null ? SLOTS.idle.from : SLOTS.walk.from + pose.step;
    else if (anim === 'hit') slot = SLOTS.hit.from + (Math.floor(now / 90) % SLOTS.hit.count);
    else if (anim === 'death') {
      if (this.shown !== 'death') this.attackAt = now;
      slot = SLOTS.death.from + Math.min(SLOTS.death.count - 1, Math.floor((now - this.attackAt) / 100));
    } else slot = SLOTS.idle.from + (Math.floor(now / 250) % SLOTS.idle.count);

    this.index = this.dir * SLOTS_PER_DIR + slot;
    const legIndex = split ? pose.legs!.dir * SLOTS.walk.count + pose.legs!.step : -1;
    // 보이는 칸이 바뀔 때만 그림을 갈아 끼운다.
    const frameKey = `${this.index}/${legIndex}`;
    if (frameKey !== this.frameKey) {
      this.frameKey = frameKey;
      if (split) {
        sprite.setTexture(...sheetRef(this.parts.upper, this.dir * (SLOTS.attack.count + SLOTS.skill.count) + slot - SLOTS.attack.from));
        legs.setTexture(...sheetRef(this.parts.legs, legIndex));
      } else sprite.setTexture(...sheetRef(this.bodySheet, this.index));
      legs.setVisible(split);
    }
    if (split) legs.setPosition(sprite.x, sprite.y);
    if (this.bodySheet === 'swordsman' && !isPlaceholder('swordsman')) {
      // 칼끝까지 담으려고 칸 안에서 옮겨 그린 만큼 되돌린다. 윗몸만 그릴 때는 허리를 달리는 다리의 허리에 맞춘다
      // 자리가 아니라 기준점을 옮겨, 그림을 따라가는 카메라와 발밑 원은 그대로 둔다
      const [x, y] = shifts.full[this.index], [ux, uy] = split ? shifts.upper[this.dir * 12 + slot - SLOTS.attack.from] : [0, 0], at = (sx: number, sy: number) => ({ x: FOOT_X / FRAME - sx / 240, y: FOOT_Y / FRAME - sy / 240 });
      this.gearShift = at(x + ux, y + uy);
      const own = split ? at(0, 0) : at(x, y);
      if (sprite.originX !== own.x || sprite.originY !== own.y) sprite.setOrigin(own.x, own.y);
    }
    if (split && legs.depth !== sprite.depth - 0.05) legs.setDepth(sprite.depth - 0.05);
    const started = anim !== this.shown ? anim : null;
    this.shown = anim;
    return started;
  }
}

