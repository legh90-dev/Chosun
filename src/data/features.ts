/** 아직 시험하는 기능의 스위치. 운영 빌드에서는 꺼져 있어 화면에 나타나지 않는다. 켜는 빌드: npm run build:town */
export const TOWN_OPEN: boolean = import.meta.env?.VITE_TOWN === '1';
