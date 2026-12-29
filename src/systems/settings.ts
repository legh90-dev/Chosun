/** 플레이어가 켜고 끄는 화면과 소리 설정 */
export const settings = {
  shake: true,
  damageNumbers: true,
  ambient: true,
  /** 효과와 장식을 줄여 성능이 낮은 기기에서도 부드럽게 한다 */
  lowSpec: false,
  /** 음량(0~100). 효과음에는 자연의 소리도 들어간다 */
  bgm: 60,
  sfx: 80,
  mute: false,
};
type Keys<T> = { [K in keyof typeof settings]: (typeof settings)[K] extends T ? K : never }[keyof typeof settings];
export type SettingKey = Keys<boolean>;
export type VolumeKey = Keys<number>;
export const VOLUME_STEP = 10;

const KEY = 'chosun-rpg-settings';
let changed: () => void = () => undefined;
/** 소리 설정이 바뀔 때 부를 것 */
export const onSoundSettings = (act: () => void): void => void (changed = act);

/** 기기마다 다르게 두는 값이므로 진행 상황과 따로 저장한다. 저장소를 쓸 수 없으면 기본값으로 둔다. */
export function loadSettings(): void {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return;
    const read = saved as Record<string, unknown>;
    for (const key of ['shake', 'damageNumbers', 'ambient', 'lowSpec', 'mute'] as const) if (typeof read[key] === 'boolean') settings[key] = read[key];
    for (const key of ['bgm', 'sfx'] as const) if (Number.isFinite(read[key])) settings[key] = clampVolume(read[key] as number);
    // 전에 소리를 꺼 둔 사람에게 갑자기 소리가 나지 않게 한다.
    if (read.sfx === undefined && read.sound === false) settings.sfx = settings.bgm = 0;
  } catch {
    // 기본값을 쓴다.
  }
}

export const clampVolume = (percent: number): number => Math.max(0, Math.min(100, Math.round(percent)));

function save(): void {
  try {
    // sound는 앞의 판이 읽던 값이다. 되돌려도 꺼 둔 소리가 다시 나지 않게 함께 적는다.
    localStorage.setItem(KEY, JSON.stringify({ ...settings, sound: settings.sfx > 0 && !settings.mute }));
  } catch {
    // 이번 접속에만 적용된다.
  }
}

export function setSetting(key: SettingKey, value: boolean): void {
  settings[key] = value;
  save();
  if (key === 'mute') changed();
}

export function setVolume(key: VolumeKey, percent: number): void {
  settings[key] = clampVolume(percent);
  save();
  changed();
}
