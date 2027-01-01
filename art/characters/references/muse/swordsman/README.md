# 프로젝트 조선 — 검객 캐릭터 디자인 샘플

## 디자인 확정안
- 20대 후반 한국 남성 검객, 상투 + 금 비녀, 긴 흑발
- 검정·짙은 남색 전통 무복 + 절제된 금 자수, 찰갑(라멜라) 어깨 갑옷·완갑
- 무기: 길고 날렵한 직선 단일 검신의 장검, 금 가드, 남색 술. 칠지도/가지형 검신 없음
- 자연스러운 인체 비율, 묵직한 전사 실루엣. 픽셀아트·SD·서양 기사 갑옷 배제

## 파일
- `01-swordsman-concept.png` — 고품질 콘셉트 (1536×2048)
- `02-swordsman-8directions-source.png` — 8방향 원본 시트
- `swordsman-8directions-sheet.png` + `swordsman-8directions-atlas.json` — Phaser 아틀라스 (프레임 512×512)
- `frames-8directions/*.png` — 방향별 투명 PNG (S, SW, W, NW, N, NE, E, SE)
- `03-swordsman-poses-source.png` — 동작 포즈 원본 시트 (남동 방향)
- `swordsman-poses-se-sheet.png` + `swordsman-poses-se-atlas.json` — 포즈 아틀라스
- `frames-poses-se/*.png` — 대기/걷기/달리기/공격 준비/베기/찌르기/피격/사망 투명 PNG
- `04-swordsman-equipment-grades.png` — 장비 등급 3단계 (기본/고급/전설)
- `*-preview.png` — 체커보드 미리보기, `frames.json` — 피벗 메타데이터

## Phaser 적용 규격
- 프레임: 512×512 통일, 발 기준선 y=472, 피벗/origin (0.5, 0.922)
- 게임 표시 높이 권장 160~190px (프레임 기준 약 0.35배 스케일), Y-sort는 발 기준선 사용
- 로딩 예시:

```js
this.load.atlas('swordsman-dir', 'swordsman-8directions-sheet.png', 'swordsman-8directions-atlas.json');
this.load.atlas('swordsman-pose', 'swordsman-poses-se-sheet.png', 'swordsman-poses-se-atlas.json');
// const spr = this.add.sprite(x, y, 'swordsman-dir', 'swordsman-idle-se').setOrigin(0.5, 0.922);
```

## 적용 가능성 검토 (중요)
- 이번 결과물은 **디자인 확정 + 키 포즈** 단계입니다. 8방향 대기 자세와 남동 방향 핵심 동작은
  바로 스프라이트로 쓸 수 있지만, 부드러운 애니메이션에는 중간 프레임이 더 필요합니다.
  권장 프레임 수(방향당): 대기 4, 걷기 8, 달리기 8, 공격 6~8, 피격 3, 사망 6.
  8방향 전부 제작하면 약 280~320프레임 규모이며, 좌우 대칭 방향(E/W, NE/NW, SE/SW)은
  반전 활용 시 절반 수준으로 줄일 수 있습니다. 단, 검을 든 손이 바뀌므로 반전 시 무기 손 확인 필요.
- 무기·장비 분리: 현재는 본체+무기 일체형입니다. 장비 교체 시스템을 위해서는
  (1) 무기만 분리한 레이어 + 손 앵커 좌표, (2) 등급별 본체 텍스처 교체 방식 중 하나가 필요합니다.
  등급 3단계 이미지가 (2) 방식의 기준이며, 무기 교체가 잦으면 (1)을 권장합니다.
- 투명 PNG 가장자리 1~2px은 적용 후 확대 확인 권장. 그림자는 포함하지 않았으므로
  게임 내 블롭 섀도를 별도로 붙이는 것을 권장합니다.

## 다음 단계
1. 이 검객 디자인을 확정할지, 얼굴/복식/색감 중 수정할 부분 확인
2. 확정 후 궁수 제작 (같은 규격: 콘셉트 → 8방향 → 포즈 → 등급)
3. 이후 애니메이션 중간 프레임 제작 범위 결정 (방향 수·프레임 수)
