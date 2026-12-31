import { settings } from '../systems/settings';

/** 신화 무기 이펙트의 세기. 고르는 설정은 아직 없어 '보통'으로 그리고, 저사양 모드에서는 가장 간단히 그린다 */
export type EffectLevel = 'high' | 'medium' | 'low';
export const effectLevel = (): EffectLevel => (settings.lowSpec ? 'low' : 'medium');
