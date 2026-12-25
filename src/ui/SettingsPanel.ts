import type Phaser from 'phaser';
import { addImage } from '../assets/textures';
import { HUNTING_RADII } from '../data/autoHunt';
import { EXP_RATES } from '../systems/AdminTools';
import { ROLE_LABEL, type Account } from '../systems/authority';
import { setSetting, settings, type SettingKey } from '../systems/settings';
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
}

const QUALITY_LABEL: Record<Quality, string> = { auto: '자동', high: '높음', medium: '보통', low: '낮음' };

/** 자동사냥, 화면, 성능 설정. 줄을 누를 때마다 다음 값으로 바뀐다. */
export class SettingsPanel extends Panel {
  /** 계정 탭. 로그인 상태에 따라 내용이 달라진다 */
  private readonly accountPage: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, private readonly world: World, private readonly account: Account, monitor: PerfMonitor, onToggle: (open: boolean) => void) {
    super(scene, '설정 (일시정지)', onToggle);
    const { config } = world.autoHunt;
    const { player } = world;
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): Row => ({
      label, active: get, value: () => (get() ? '켜짐' : '꺼짐'), next: () => set(!get()),
    });
    const setting = (key: SettingKey, label: string) => toggle(label, () => settings[key], (v) => setSetting(key, v));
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
      ['화면', [setting('shake', '화면 흔들림'), setting('damageNumbers', '피해 숫자'), setting('ambient', '배경 효과(낙엽, 안개)')]],
      ['소리', [setting('sound', '효과음')]],
      ['성능', [
        {
          label: '화질', active: () => true, value: () => QUALITY_LABEL[viewport.quality],
          next: () => setQuality(scene.game, QUALITIES[(QUALITIES.indexOf(viewport.quality) + 1) % QUALITIES.length]),
        },
        setting('lowSpec', '저사양 모드(효과와 장식 줄이기)'),
        toggle('성능 모니터 (개발자용)', () => monitor.shown, () => monitor.toggle()),
      ]],
    ];

    const pages = tabs.map(([, rows]) => scene.add.container(0, 0, rows.flatMap((row, i) => this.createRow(row, -50 + i * 56))));
    this.accountPage = scene.add.container(0, 0);
    pages.push(this.accountPage);
    this.fillAccount();
    account.onChange = () => this.fillAccount();
    const heads = [...tabs.map(([title]) => title), '계정'].map((title, i) => {
      const x = (i - 2.5) * 69;
      const back = scene.add.rectangle(x, -108, 66, 48).setInteractive({ useHandCursor: true }).on('pointerdown', () => select(i));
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

  /** 일반 계정에는 관리자 설정을 아예 만들지 않는다. */
  private fillAccount(): void {
    const { account, world, scene } = this;
    const { roles } = account;
    const { admin } = world;
    const parts = [
      ...this.createRow({ label: '지금 계정', active: () => roles.length > 0, value: () => (roles.length ? roles.map((r) => ROLE_LABEL[r]).join(', ') : '일반'), next: () => undefined }, -50),
      ...this.createRow(roles.length === 2
        ? { label: '로그아웃', active: () => true, value: () => '누르기', next: () => account.signOut() }
        : { label: '인증 코드', active: () => true, value: () => '입력', next: () => askCode(account) }, 6),
    ];
    if (roles.length === 1) {
      const out = scene.add.rectangle(20, 6, 116, 40, 0xffffff, 0.1).setInteractive({ useHandCursor: true }).on('pointerdown', () => account.signOut());
      parts.push(out, this.text(20, 6, '로그아웃', 17, '#efe3c8').setOrigin(0.5));
    }
    if (admin.available) {
      parts.push(this.text(-188, 47, '관리자 설정: 경험치 배율', 17, '#ffd97c').setOrigin(0, 0.5));
      const buttons = EXP_RATES.map((rate, i) => {
        const x = -150 + i * 100;
        const back = scene.add.rectangle(x, 82, 94, 44).setName(`expRate${rate}`).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          admin.setExpRate(rate);
          paint();
        });
        return { rate, back, text: this.text(x, 82, `${rate}배`, 19, '#ffffff').setOrigin(0.5) };
      });
      const paint = () => buttons.forEach(({ rate, back, text }) => {
        const on = rate === admin.expRate;
        back.setFillStyle(on ? 0x8a2f2b : 0xffffff, on ? 0.9 : 0.08);
        text.setColor(on ? '#ffe9b8' : '#c9bfae');
      });
      paint();
      parts.push(...buttons.flatMap((b) => [b.back, b.text]));
    }
    this.accountPage.removeAll(true);
    this.accountPage.add(parts);
  }

  private createRow(row: Row, y: number): Phaser.GameObjects.GameObject[] {
    const value = this.text(188, y, '', 21, '#ffffff').setOrigin(1, 0.5);
    const refresh = () => value.setText(row.value()).setColor(row.active() ? '#9ff0bd' : '#a49aa0');
    const back = this.scene.add.rectangle(0, y, 404, 50, 0xffffff, 0.05).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      row.next();
      refresh();
    });
    refresh();
    return [back, this.text(-188, y, row.label, 20, '#efe3c8').setOrigin(0, 0.5), value];
  }
}
