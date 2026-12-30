import type Phaser from 'phaser';
import { addImage } from '../assets/textures';
import { HUNTING_RADII } from '../data/autoHunt';
import { EVENT_RATES } from '../data/events';
import { EXP_RATES } from '../systems/AdminTools';
import { ROLE_LABEL, type Account } from '../systems/authority';
import { play } from '../systems/AudioManager';
import { EFFECT_LEVELS, VOLUME_STEP, setEffects, setSetting, setVolume, settings, type EffectLevel, type SettingKey, type VolumeKey } from '../systems/settings';
import type { World } from '../systems/World';
import { QUALITIES, setQuality, viewport, type Quality } from '../systems/viewport';
import { askCode } from './CodeDialog';
import type { PerfMonitor } from './PerfMonitor';
import { Panel } from './Panel';

interface Row {
  label: string;
  value: () => string;
  /** 꺼진 항목은 흐리게 표시한다 */
  active: () => boolean;
  next: () => void;
  /** 있으면 줄이는 단추도 함께 둔다. next는 늘리는 쪽이다 */
  back?: () => void;
  name?: string;
}

/** 계정 탭 첫 줄의 높이. 권한이 둘 다 있어도 단추가 모두 들어가도록 위에서부터 채운다 */
const ACCOUNT_Y = -60;
const QUALITY_LABEL: Record<Quality, string> = { auto: '자동', high: '높음', medium: '보통', low: '낮음' };

export const EFFECT_LABEL: Record<EffectLevel, string> = { high: '화려하게', medium: '보통', low: '간단히' };

/** 자동사냥, 화면, 성능 설정. 줄을 누를 때마다 다음 값으로 바뀐다. */
export class SettingsPanel extends Panel {
  /** 계정 탭. 로그인 상태에 따라 내용이 달라진다 */
  private readonly accountPage: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, private readonly world: World, private readonly account: Account, monitor: PerfMonitor, onToggle: (open: boolean) => void, onHud: (() => void) | null = null) {
    super(scene, '설정 (일시정지)', onToggle);
    const { config } = world.autoHunt;
    const { player } = world;
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): Row => ({
      label, active: get, value: () => (get() ? '켜짐' : '꺼짐'), next: () => set(!get()),
    });
    const setting = (key: SettingKey, label: string) => toggle(label, () => settings[key], (v) => setSetting(key, v));
    const volume = (key: VolumeKey, label: string): Row => {
      const step = (by: number) => () => {
        setVolume(key, settings[key] + by);
        // 바꾼 크기를 바로 들려준다.
        if (key === 'sfx') play('item-rare');
      };
      return { label, name: `volume-${key}`, active: () => settings[key] > 0 && !settings.mute, value: () => `${settings[key]}`, next: step(VOLUME_STEP), back: step(-VOLUME_STEP) };
    };
    const tabs: [string, Row[]][] = [
      ['자동사냥', [
        {
          label: '사냥 범위', active: () => true, value: () => `${config.huntingRadius}칸`,
          next: () => {
            const i = HUNTING_RADII.findIndex((r) => r === config.huntingRadius);
            config.huntingRadius = HUNTING_RADII[(i + 1) % HUNTING_RADII.length];
          },
        },
        toggle('범위를 벗어나면 기준점으로 복귀', () => config.returnToAnchor, (v) => (config.returnToAnchor = v)),
        toggle('직접 이동할 때 자동 공격', () => player.autoAttack, (v) => (player.autoAttack = v)),
      ]],
      ['보스', [
        toggle('준보스가 나타나면 먼저 공격', () => config.bossPriority, (v) => (config.bossPriority = v)),
        toggle('위험하면 물러나 일반 사냥으로', () => config.bossRetreat, (v) => (config.bossRetreat = v)),
      ]],
      ['화면', [setting('shake', '화면 흔들림'), setting('damageNumbers', '피해 숫자'), setting('ambient', '배경 효과(낙엽, 안개)'),
        ...(onHud ? [{ label: 'HUD 크기와 투명도', active: () => true, value: () => '조절하기', next: onHud }] : [])]],
      ['소리', [volume('bgm', '배경음악'), volume('sfx', '효과음'), setting('mute', '전체 음소거')]],
      ['성능', [
        {
          label: '화질', active: () => true, value: () => QUALITY_LABEL[viewport.quality],
          next: () => setQuality(scene.game, QUALITIES[(QUALITIES.indexOf(viewport.quality) + 1) % QUALITIES.length]),
        },
        {
          // 저사양 모드에서는 고른 것과 상관없이 간단히 그리므로 흐리게 보인다.
          label: '무공 이펙트', name: 'effects', active: () => !settings.lowSpec, value: () => EFFECT_LABEL[settings.lowSpec ? 'low' : settings.effects],
          next: () => setEffects(EFFECT_LEVELS[(EFFECT_LEVELS.indexOf(settings.effects) + 1) % EFFECT_LEVELS.length]),
        },
        setting('lowSpec', '저사양 모드(효과와 장식 줄이기)'),
        toggle('성능 모니터 (개발자용)', () => monitor.shown, () => monitor.toggle()),
      ]],
    ];

    const pages = tabs.map(([, rows]) => scene.add.container(0, 0, rows.flatMap((row, i) => this.createRow(row, rows.length > 3 ? -58 + i * 47 : -50 + i * 56, rows.length > 3 ? 43 : 50))));
    this.accountPage = scene.add.container(0, 0);
    pages.push(this.accountPage);
    this.fillAccount();
    account.onChange = () => this.fillAccount();
    const heads = [...tabs.map(([title]) => title), '계정'].map((title, i) => {
      const x = (i - 2.5) * 69;
      const back = scene.add.rectangle(x, -108, 66, 48).setName(`tab-${i}`).setInteractive({ useHandCursor: true }).on('pointerdown', () => select(i));
      return { back, text: this.text(x, -108, title, 15.5, '#ffffff').setOrigin(0.5) };
    });
    const select = (index: number) => {
      pages.forEach((p, i) => p.setVisible(i === index));
      heads.forEach((h, i) => {
        h.back.setFillStyle(i === index ? 0x8a2f2b : 0xffffff, i === index ? 0.85 : 0.07);
        h.text.setColor(i === index ? '#ffe9b8' : '#a49aa0');
      });
    };
    select(0);
    const button = addImage(scene, 'uiButton', 0, 142).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.close());
    this.box.add([...heads.flatMap((h) => [h.back, h.text]), ...pages, button, this.text(0, 142, '계속하기', 23, '#fff0cc').setOrigin(0.5)]);
  }

  /** 일반 계정에는 배율 설정을 아예 만들지 않는다. 관리자와 개발자의 설정은 저마다의 권한이 있을 때만 나온다. */
  private fillAccount(): void {
    const { account, world, scene } = this;
    const { roles } = account;
    const { admin, expRates } = world;
    const parts: Phaser.GameObjects.GameObject[] = this.createRow({ label: roles.length ? '계정' : '지금 계정', active: () => roles.length > 0, value: () => (roles.length ? roles.map((r) => ROLE_LABEL[r]).join(', ') : '일반'), next: () => undefined }, ACCOUNT_Y);
    if (roles.length) {
      const out = scene.add.rectangle(-70, ACCOUNT_Y, 108, 40, 0xffffff, 0.1).setName('signOut').setInteractive({ useHandCursor: true }).on('pointerdown', () => account.signOut());
      parts.push(out, this.text(-70, ACCOUNT_Y, '로그아웃', 17, '#efe3c8').setOrigin(0.5));
    }
    let y = ACCOUNT_Y + 46;
    if (account.takesCodes && roles.length < 2) {
      parts.push(...this.createRow({ label: '인증 코드', active: () => true, value: () => '입력', next: () => askCode(account) }, y));
      y += 46;
    }
    const total = this.text(0, 0, '', 15.5, '#ffd97c').setOrigin(0.5).setName('expFinal');
    const paints: (() => void)[] = [() => total.setText(`지금 적용되는 경험치: ${expRates.dev > 1 ? `개발자 ${expRates.dev}` : `기본 ${expRates.base}`} × 이벤트 ${expRates.event} = ${expRates.final}배`)];
    const rates = (label: string, name: string, list: readonly number[], get: () => number, set: (rate: number) => void) => {
      const at = y;
      parts.push(this.text(-198, at, label, 16.5, '#ffd97c').setOrigin(0, 0.5));
      for (const [i, rate] of list.entries()) {
        const x = -14 + i * 62;
        const back = scene.add.rectangle(x, at, 58, 39).setName(`${name}${rate}`).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          set(rate);
          for (const paint of paints) paint();
        });
        const text = this.text(x, at, `${rate}배`, 17.5, '#ffffff').setOrigin(0.5);
        paints.push(() => {
          const on = rate === get();
          back.setFillStyle(on ? 0x8a2f2b : 0xffffff, on ? 0.9 : 0.08);
          text.setColor(on ? '#ffe9b8' : '#c9bfae');
        });
        parts.push(back, text);
      }
      y += 42;
    };
    if (admin.available) rates('관리자 기본 배율', 'expRate', EXP_RATES, () => admin.expRate, (r) => admin.setExpRate(r));
    if (expRates.canSetEvent) rates('이벤트 배율', 'eventRate', EVENT_RATES, () => expRates.eventChoice, (r) => expRates.setEvent(r));
    if (expRates.canTest) rates('개발자 테스트 배율', 'devRate', EXP_RATES, () => expRates.dev, (r) => expRates.setDev(r));
    if (roles.length) {
      total.setY(y - 15);
      parts.push(total);
    } else total.destroy();
    for (const paint of roles.length ? paints : []) paint();
    this.accountPage.removeAll(true);
    this.accountPage.add(parts);
  }

  /** 줄마다 지금 값을 다시 적는 일 */
  private readonly rows: (() => void)[] = [];

  private createRow(row: Row, y: number, height = 50): Phaser.GameObjects.GameObject[] {
    const value = this.text(188, y, '', 21, '#ffffff').setOrigin(1, 0.5);
    const refresh = () => value.setText(row.value()).setColor(row.active() ? '#9ff0bd' : '#a49aa0');
    const press = (act: () => void) => () => {
      act();
      play('ui-click');
      // 저사양 모드처럼 다른 줄의 값도 바꾸는 것이 있다.
      for (const paint of this.rows) paint();
    };
    refresh();
    this.rows.push(refresh);
    if (row.back) {
      value.setOrigin(0.5, 0.5).setX(100).setName(`${row.name}-value`);
      const step = (x: number, sign: string, side: string, act: () => void) => [
        this.scene.add.rectangle(x, y, 62, height - 4, 0xffffff, 0.12).setName(`${row.name}-${side}`).setInteractive({ useHandCursor: true }).on('pointerdown', press(act)),
        this.text(x, y, sign, 27, '#ffe9b8').setOrigin(0.5),
      ];
      return [this.scene.add.rectangle(0, y, 404, height, 0xffffff, 0.05), this.text(-188, y, row.label, 20, '#efe3c8').setOrigin(0, 0.5), value, ...step(30, '−', 'down', row.back), ...step(170, '+', 'up', row.next)];
    }
    const back = this.scene.add.rectangle(0, y, 404, height, 0xffffff, 0.05).setInteractive({ useHandCursor: true }).on('pointerdown', press(row.next));
    if (row.name) back.setName(row.name);
    return [back, this.text(-188, y, row.label, 20, '#efe3c8').setOrigin(0, 0.5), value];
  }
}
