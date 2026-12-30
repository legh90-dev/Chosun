import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BGM, SOUNDS, SOUND_IDS, bgmOf, forgeSound, groupOf, type SoundId } from '../../src/data/sounds';
import { SKILLS } from '../../src/data/skills';
import { ITEMS } from '../../src/data/items';
import { MONSTERS } from '../../src/data/monsters';
import { soundsFor } from '../../src/scenes/combatSounds';
import { LIMIT, audio, ceilingCurve, volumeOf } from '../../src/systems/AudioManager';
import { firstEffects, loadSettings, setEffects, setSetting, setVolume, settings } from '../../src/systems/settings';
import { Voices } from '../../src/systems/voices';
import type { WorldEvent } from '../../src/systems/World';
import credits from '../../docs/AUDIO_CREDITS.md?raw';
import cc0 from '../../tools/audio/CC0_SOURCES.md?raw';

const names = (found: Record<string, unknown>, from: string) => Object.keys(found).map((p) => p.slice(p.indexOf(from) + from.length)).sort();
const files = names(import.meta.glob('../../src/assets/audio/sfx/*'), 'audio/sfx/');
const tracks = names(import.meta.glob('../../src/assets/audio/bgm/*'), 'audio/bgm/');
const masters = names(import.meta.glob('../../audio/sfx/*/*'), 'audio/sfx/').map((f) => f.replace(/\.(wav|flac)$/, ''));

describe('효과음 파일', () => {
  it('45종 66개가 표와 하나도 어긋나지 않게 있고, 원본도 함께 있다', () => {
    const wanted = SOUND_IDS.flatMap((id) => Array.from({ length: SOUNDS[id].variants }, (_, i) => `${id}_${i + 1}.mp3`)).sort();
    expect([SOUND_IDS.length, files.length]).toEqual([45, 66]);
    expect(files).toEqual(wanted);
    expect(masters).toEqual(files.map((f) => f.replace('-', '/').replace('.mp3', '')).sort());
  });

  it('게임에 든 소리는 모두 출처와 권리가 문서에 적혀 있다', () => {
    for (const id of SOUND_IDS) expect(credits, id).toContain(`\`${id}\``);
    for (const f of tracks) {
      expect(Object.keys(BGM)).toContain(f.replace('.mp3', ''));
      expect(credits).toContain(`\`bgm/${f}\``);
    }
    expect(cc0).toContain('CC0');
  });

  it('자주 나는 소리에는 변형이 둘에서 넷 있다', () => {
    for (const id of ['swordsman-slash', 'swordsman-heavy', 'archer-shoot', 'archer-hit', 'monster-hit', 'monster-die', 'common-hurt'] as SoundId[]) expect(SOUNDS[id].variants).toSatisfy((n: number) => n >= 2 && n <= 4);
    expect(groupOf('swordsman-orbhit')).toBe('swordsman');
    expect([bgmOf('cheongun'), bgmOf('forest')]).toEqual(['cheongun', null]);
  });
});

describe('겹침과 우선순위', () => {
  const voice = (id: SoundId, from: number, stop = () => {}) => ({ id, from, until: from + 5, stop });

  it('같은 소리는 정한 간격 안에 다시 나지 않고, 바로 앞의 변형을 되풀이하지 않는다', () => {
    const v = new Voices();
    const got: number[] = [];
    for (let t = 0; t < 40; t += 0.05) {
      const turn = v.admit('swordsman-slash', t, 20);
      if (turn) got.push(turn.variant);
    }
    expect(got.length).toBeLessThanOrEqual(Math.ceil(40 / SOUNDS['swordsman-slash'].gap));
    expect(got.every((n, i) => i === 0 || n !== got[i - 1])).toBe(true);
    expect(new Set(got)).toEqual(new Set([1, 2, 3, 4]));
  });

  it('같은 소리는 정한 수까지만 겹치고 겹칠수록 작아진다', () => {
    const v = new Voices();
    const stopped = vi.fn();
    const gains = [0, 1, 2, 3].map((t) => {
      const turn = v.admit('swordsman-slash', t, 20)!;
      v.add(voice('swordsman-slash', t, stopped));
      return turn.gain;
    });
    expect(gains[1]).toBeLessThan(gains[0]);
    expect(gains[2]).toBeLessThan(gains[1]);
    expect(v.count).toBe(SOUNDS['swordsman-slash'].most);
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('자리가 모자라면 자잘한 소리가 보상과 보스의 소리에 자리를 내주고, 거꾸로는 되지 않는다', () => {
    const v = new Voices();
    const quiet = vi.fn();
    v.admit('ui-item', 0, 2); v.add(voice('ui-item', 0, quiet));
    v.admit('common-levelup', 0, 2); v.add(voice('common-levelup', 0));
    expect(v.admit('item-legend', 0.1, 2)).not.toBeNull();
    v.add(voice('item-legend', 0.1));
    expect(quiet).toHaveBeenCalledTimes(1);
    expect(v.admit('monster-hit', 0.2, 2)).toBeNull();
    expect([v.playing('common-levelup'), v.playing('item-legend')]).toEqual([true, true]);
  });

  it('끝난 소리는 자리를 차지하지 않는다', () => {
    const v = new Voices();
    v.admit('forge-start', 0, 1); v.add(voice('forge-start', 0));
    expect(v.admit('ui-click', 1, 1)).toBeNull();
    expect(v.admit('ui-click', 6, 1)).not.toBeNull();
  });
});

describe('음량', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    Object.assign(settings, { bgm: 60, sfx: 80, mute: false });
  });
  const KEY = 'chosun-rpg-settings';

  it('배경음악과 효과음을 따로 바꾸고 다시 열어도 남는다', () => {
    setVolume('bgm', 30);
    setVolume('sfx', 130);
    setSetting('mute', true);
    Object.assign(settings, { bgm: 1, sfx: 1, mute: false });
    loadSettings();
    expect(settings).toMatchObject({ bgm: 30, sfx: 100, mute: true });
  });

  it('전에 소리를 꺼 둔 사람은 꺼진 채로, 다른 설정은 그대로 이어진다', () => {
    kept.set(KEY, JSON.stringify({ shake: false, damageNumbers: true, ambient: false, sound: false, lowSpec: false }));
    loadSettings();
    expect(settings).toMatchObject({ sfx: 0, bgm: 0, mute: false, shake: false, ambient: false });
    Object.assign(settings, { bgm: 60, sfx: 80, shake: true, ambient: true });
    kept.set(KEY, JSON.stringify({ sound: true }));
    loadSettings();
    expect(settings).toMatchObject({ sfx: 80, bgm: 60 });
    // 앞의 판으로 되돌려도 켜고 끈 것이 이어진다.
    setVolume('sfx', 0);
    expect(JSON.parse(kept.get(KEY)!).sound).toBe(false);
  });

  it('상한 값은 버리고, 음량은 0에서 1 사이로만 바뀐다', () => {
    kept.set(KEY, JSON.stringify({ bgm: 'loud', sfx: -40, mute: 3 }));
    loadSettings();
    expect(settings).toMatchObject({ bgm: 60, sfx: 0, mute: false });
    expect([volumeOf(-5), volumeOf(0), volumeOf(100), volumeOf(400)]).toEqual([0, 0, 1, 1]);
    const steps = Array.from({ length: 11 }, (_, i) => volumeOf(i * 10));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('무공 이펙트의 세기는 저장되고, 모르는 값은 버리며, 옛 설정을 쓰던 사람은 기기에 맞는 처음 값을 쓴다', () => {
    expect([firstEffects(5), firstEffects(0), firstEffects(undefined)]).toEqual(['medium', 'high', 'high']);
    const first = settings.effects;
    kept.set(KEY, JSON.stringify({ shake: true, lowSpec: false }));
    loadSettings();
    expect(settings.effects).toBe(first);
    setEffects('low');
    settings.effects = 'high';
    loadSettings();
    expect(settings.effects).toBe('low');
    for (const wrong of ['ultra', 3, null, true]) {
      kept.set(KEY, JSON.stringify({ effects: wrong }));
      loadSettings();
      expect(settings.effects).toBe('low');
    }
    settings.effects = first;
  });

  it('제한 곡선은 작은 소리를 그대로 두고 어떤 입력도 한도를 넘기지 않는다', () => {
    const c = ceilingCurve();
    expect(Math.max(...c)).toBeLessThanOrEqual(LIMIT.ceiling + 1e-6);
    expect(Math.min(...c)).toBeGreaterThanOrEqual(-LIMIT.ceiling - 1e-6);
    c.forEach((y, i) => { const x = (i / (c.length - 1)) * 2 - 1; if (Math.abs(x) <= 0.8) expect(y).toBeCloseTo(x, 5); });
  });

  it('소리를 켤 수 없는 곳에서는 조용히 넘어간다', () => {
    expect(audio.play('ui-click')).toBe(false);
    expect(() => { audio.setBgm('cheongun'); audio.stop('forge-start'); audio.setBgm(null); }).not.toThrow();
  });
});

describe('게임의 일과 소리', () => {
  const at = { x: 0, y: 0 };
  const ids = (e: unknown, who: 'archer' | 'swordsman' = 'swordsman', summoned = false) => soundsFor(e as WorldEvent, who, summoned).map(([id]) => id);
  const slash = (o: object) => ({ type: 'slash', pos: at, dir: at, reach: 1, arc: 1, heavy: false, skill: null, hits: 1, ...o });

  it('검객: 맞은 칼, 크게 벤 칼, 빗나간 칼, 무공의 소리가 다르다', () => {
    expect([ids(slash({})), ids(slash({ heavy: true })), ids(slash({ hits: 0 })), ids(slash({ hits: 0, heavy: true }))]).toEqual([['swordsman-slash'], ['swordsman-heavy'], ['swordsman-swing'], ['swordsman-swing']]);
    expect(ids({ type: 'skillUsed', id: 'crescent', from: at, radius: 1 })).toEqual(['swordsman-crescent']);
    expect(ids({ type: 'skillUsed', id: 'flash', from: at, radius: 1 })).toEqual(['swordsman-heavy']);
    // 휘두르기 시작할 때 낸 소리를 닿을 때 또 내지 않는다.
    expect(ids(slash({ skill: 'crescent', heavy: true }))).toEqual([]);
    expect(ids(slash({ skill: 'chainBlade' }))).toEqual(['swordsman-slash']);
    expect(ids({ type: 'orbHit', pos: at, dir: at, tier: 1 })).toEqual(['swordsman-orbhit']);
  });

  it('궁수와 공통: 명중, 피격, 방어, 회복, 이동 무공', () => {
    const hit = (target: string, crit = false) => ({ type: 'damage', target, pos: at, amount: 1, crit, dir: at });
    expect([ids(hit('monster'), 'archer'), ids(hit('monster', true), 'archer'), ids(hit('monster')), ids(hit('player'))]).toEqual([['archer-hit'], ['archer-hit', 'monster-hit'], ['monster-hit'], ['common-hurt']]);
    for (const s of Object.values(SKILLS)) {
      const got = ids({ type: 'skillUsed', id: s.skillId, from: at, radius: 1 }, 'archer');
      const want = { nova: 'archer-fullmoon', shield: 'common-guard', dash: 'common-dash', heal: 'common-heal' }[s.effect.kind as string];
      if (want) expect(got, s.skillName).toEqual([want]);
    }
  });

  it('몬스터와 보스: 처치, 출현, 소환, 처치의 소리가 다르다', () => {
    const monster = (rank: string) => ({ def: Object.values(MONSTERS).find((m) => m.rank === rank) });
    expect([ids({ type: 'monsterDeath', monster: monster('normal') }), ids({ type: 'monsterDeath', monster: monster('boss') }), ids({ type: 'monsterDeath', monster: monster('midboss') })]).toEqual([['monster-die'], ['monster-bossdie'], ['monster-bossdie']]);
    expect([ids({ type: 'bossSpawn', monster: monster('boss'), omen: '' }), ids({ type: 'bossSpawn', monster: monster('boss'), omen: '' }, 'archer', true)]).toEqual([['monster-boss'], ['monster-summon']]);
    expect([ids({ type: 'areaStrike', roar: true }), ids({ type: 'areaStrike', roar: false }), ids({ type: 'blink' })]).toEqual([['monster-roar'], ['monster-slam'], ['monster-blink']]);
  });

  it('아이템: 드물수록 큰 소리가 나고, 경험치와 골드는 소리가 없다', () => {
    const pick = (grade: string, type = 'equipment') => ids({ type: 'pickup', kind: 'item', itemId: [...ITEMS.values()].find((i) => i.grade === grade && i.type === type)!.id });
    expect([pick('common'), pick('uncommon'), pick('rare'), pick('hero'), pick('legend'), pick('mythic')]).toEqual([['item-common'], ['item-common'], ['item-rare'], ['item-epic'], ['item-legend'], ['item-legend']]);
    expect([ids({ type: 'pickup', kind: 'exp', itemId: '' }), ids({ type: 'pickup', kind: 'gold', itemId: '' })]).toEqual([[], []]);
  });

  it('강화: +6까지는 성공, +7은 대성공, 부서지면 파괴의 소리다', () => {
    for (let to = 1; to <= 6; to++) expect(forgeSound(true, to, false)).toBe('forge-win');
    expect(forgeSound(true, 7, false)).toBe('forge-great');
    for (let from = 3; from <= 6; from++) expect(forgeSound(false, from, true)).toBe('forge-break');
    // 부서지지 않는 실패는 지금은 없다. 생기면 실패의 소리를 쓴다.
    expect(forgeSound(false, 6, false)).toBe('forge-fail');
  });
});
