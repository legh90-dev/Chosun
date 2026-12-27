/** 아직 시험하는 기능의 스위치. 운영 빌드에서는 꺼져 있어 화면에 나타나지 않는다. 켜는 빌드: npm run build:town */
export const TOWN_OPEN: boolean = import.meta.env?.VITE_TOWN === '1';
/** Vercel 프리뷰에 올리는 시험판. 서버에 연결하는 코드가 빌드에 들어가지 않는다. 켜는 빌드: npm run build:preview */
export const PREVIEW: boolean = import.meta.env?.VITE_PREVIEW === '1';
export const PREVIEW_NOTE = '현재는 개발용 시험판입니다. 온라인 기능은 사용할 수 없습니다.';
