/** 마을과 그 안의 기능. 온라인, 마을, 프리뷰 빌드에서 켜진다. 기기에 저장하는 혼자 하는 빌드(npm run build)에서만 꺼져 있다 */
export const TOWN_OPEN: boolean = import.meta.env?.VITE_TOWN === '1';
/** Vercel 프리뷰에 올리는 시험판. 서버에 연결하는 코드가 빌드에 들어가지 않는다. 켜는 빌드: npm run build:preview */
export const PREVIEW: boolean = import.meta.env?.VITE_PREVIEW === '1';
export const PREVIEW_NOTE = '현재는 개발용 시험판입니다. 온라인 기능은 사용할 수 없습니다.';
