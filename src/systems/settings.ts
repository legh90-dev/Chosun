/** 플레이어가 켜고 끄는 화면과 소리 설정 */
export const settings = {
  shake: true,
  damageNumbers: true,
  ambient: true,
  sound: true,
  /** 효과와 장식을 줄여 성능이 낮은 기기에서도 부드럽게 한다 */
  lowSpec: false,
};
export type SettingKey = keyof typeof settings;

const KEY = 'chosun-rpg-settings';

/** 기기마다 다르게 두는 값이므로 진행 상황과 따로 저장한다. 저장소를 쓸 수 없으면 기본값으로 둔다. */
export function loadSettings(): void {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return;
    for (const key of Object.keys(settings) as SettingKey[]) {
      const value = (saved as Record<string, unknown>)[key];
      if (typeof value === 'boolean') settings[key] = value;
    }
  } catch {
    // 기본값을 쓴다.
  }
}

export function setSetting(key: SettingKey, value: boolean): void {
  settings[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // 이번 접속에만 적용된다.
  }
}
