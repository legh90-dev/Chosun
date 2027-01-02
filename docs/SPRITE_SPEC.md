# 플레이어 스프라이트 규격

**2026-12-28에 공식 디자인으로 바꾸었다.** 지금의 규격은 이 상자의 내용이 먼저다. 그 아래는 바꾸기 전(2026-12-27)의 조사 기록이다.

> - 주인공의 몸, 다리, 윗몸, 무기는 칸이 **240×240px**(규격의 1.5배)이다. 화면에 보이는 크기, 칸의 차례, 발 기준점의 비율, 동작의 시간은 전과 같다. 게임이 최대 1.5배로 확대해 그리므로 160px 칸은 흐려졌다.
> - 묶음은 몸과 기본 무기를 나누었다. 검객 2048×2304(2027-01-02 [한 칸씩 그린 그림](v0.17.0-swordsman-frames.md)), 궁수 1984×1853이다.
> - 몸, 기본 무기, 달리며 공격하는 조각을 올린 그래픽 메모리는 약 23MB다(전에는 약 13MB).
> - 검객은 2027-01-01부터 dev.25까지 [Muse 그림을 조각으로 나누어 관절에 맞춰 움직였다](v0.17.0-muse-renewal.md).
> - 몬스터와 주민은 160px 칸 그대로다.
> - 그리는 법: `node tools/art/build.mjs 이름...`, 묶는 법: `node tools/art/pack.mjs`.

## 지금의 구조

| 항목 | 값 | 어디에 |
|---|---|---|
| 한 칸 | 160×160px, 투명 | `src/assets/sheetLayout.ts` |
| 온몸 시트 | 2560×2560px, 16열×16행, 256칸 | `art/characters/*_body.webp` |
| 방향 | 8방향. 동, 남동, 남, 남서, 서, 북서, 북, 북동 순서로 32칸씩 | `sheetLayout.ts` |
| 동작 | 대기 4, 달리기 8, 공격 6(준비 3, 타격 3), 무공 6, 피격 2, 쓰러짐 6 | `sheetLayout.ts` |
| 발 기준점 | 칸 안의 (80, 134) | `sheetLayout.ts` |
| 움직이며 공격 | 다리 8방향×8칸(2560×640), 윗몸 8방향×12칸(2560×960)을 겹친다 | `PlayerView.ts` |
| 직업 하나의 몸 | 256 + 64 + 96 = **416칸** | 아래 '칸 수' |
| 무기 | 몸과 같은 규격의 시트를 그 위에 겹친다. 몸에 가리는 곳은 미리 지운다 | `ActorView.ts` |
| 표시 배율 | 0.86 | `manifest/characters.ts` |
| 충돌 | 반지름 0.3칸의 원. 그림과 무관하다 | `data/player.ts` |
| 이름과 체력 막대 | 발에서 108 단위 위(배율 적용 전) | `manifest/characters.ts` |
| 시점 | 2:1 쿼터뷰, 한 칸 96×48 | `systems/iso.ts` |

### 칸 수

2026-12-27에 소스와 시트 파일을 직접 세어 확인했다. 모든 칸이 비어 있지 않다.

| 시트 | 계산 | 칸 | 쓰는 때 |
|---|---|---|---|
| 온몸 `_body` | 8방향 × (대기 4 + 달리기 8 + 공격 6 + 무공 6 + 피격 2 + 쓰러짐 6) | **256** | 대부분의 동작 |
| 다리 `_legs` | 8방향 × 달리기 8 | 64 | 달리면서 공격할 때 아랫몸 |
| 윗몸 `_upper` | 8방향 × (공격 6 + 무공 6) | 96 | 달리면서 공격할 때 윗몸 |
| 합계 | | **416** | |

직업의 동작은 256칸이 맞다. 416칸은 달리는 방향과 베는 방향이 다를 때 다리와 윗몸을 따로 겹치려고 나눠 둔 160칸을 더한 것이다. 이 160칸은 256칸과 같은 자세에서 자동으로 나오므로 따로 그리는 일은 아니다. 무기는 몸과 별개로 종류마다 256칸이다.

대기 자세의 높이는 그림 안에서 검객 약 110px, 궁수 약 125px(모자 깃 포함)이다.

**재생:** 대기 한 칸 250ms, 피격 90ms, 쓰러짐 100ms. 공격과 무공은 직업의 공격 시간을 6칸으로 나눈다. 달리기는 시간이 아니라 나아간 거리로 넘긴다. 한 바퀴가 그림에서 146 단위이며 `gait.ts`의 `STRIDE`와 어긋나면 발이 미끄러진다.

**장비:** 무기의 겉모습만 바뀐다. 직업마다 기본 1종과 희귀, 영웅, 전설, 화염, 호랑이 5종이 있다. 옷과 투구는 겉모습에 반영되지 않는다.

**만드는 방법:** 지금 그림은 이미지 파일을 그린 것이 아니라 `tools/art/swordsman.js`, `archer.js`가 관절을 계산해 그린다. `build.mjs`가 `art/`에, `pack.mjs`가 `public/assets`에 만든다.

### 화면에 보이는 크기

높이 110px인 인물을 계산한 값이다. 실제 기기에서 잰 것이 아니다.

| 화면 | CSS 배율 | 보이는 높이 |
|---|---|---|
| 휴대폰 가로 844×390 | 0.65 | 약 61px |
| 태블릿 1152×660 | 0.99 | 약 94px |
| PC 1366×768 | 1.07 | 약 101px |
| PC 1920×1080 | 1.5 | 약 142px |

얼굴은 휴대폰에서 10px 안팎이다. 눈매와 수염은 거의 보이지 않으므로 두 직업은 **색과 실루엣**으로 구분되어야 한다.
PC 높은 화질(캔버스 배율 1.5)에서는 160px 칸이 1.29배로 늘어나 조금 흐려진다.

## 레퍼런스와 지금의 차이

| | 지금 | 공식 디자인 |
|---|---|---|
| 검객 색 | **붉은** 겉옷 `#7c2a2c`, 붉은 머리띠 | 먹색과 남색 |
| 궁수 색 | **파란** 겉옷 `#2c4a7c`, 붉은 허리띠 | 초록과 갈색 |
| 궁수 머리 | 깃을 꽂은 전립 | 모자 없음, 긴 머리와 머리띠 |
| 궁수 어깨 | 두 어깨가 같다 | 왼쪽만 갑옷 |
| 화살통 | 등 | 오른쪽 허리 |
| 검객 칼 | 뽑아 들고 있다 | 칼집에 든 채 왼손에 |

색이 완전히 달라 지금 그림을 조금 고치는 것으로는 맞지 않는다. 화면에 함께 나오는 작은 초상(`uiPortrait`, `uiPortraitSword`), 전신 그림(`uiFigureArcher`, `uiFigureSword`), 직업 색(`classes.ts`의 `color`)도 같은 때에 바꿔야 한다.

## 새로 만들 규격

칸 수, 순서, 발 기준점, 배율을 그대로 둔다. 그러면 그림 파일만 바꾸면 되고 전투와 이동 코드는 고치지 않는다.

| 파일(직업마다) | 크기 | 칸 |
|---|---|---|
| `<직업>_body.webp` | 2560×2560 | 256 |
| `<직업>_legs.webp` | 2560×640 | 64 |
| `<직업>_upper.webp` | 2560×960 | 96 |
| 기본 무기 1장, 등급 무기 5장 | 각 2560×2560 | 1536 |

- 직업 하나에 416칸의 몸과 1536칸의 무기가 필요하다. 무기는 손의 위치가 그대로면 지금 것을 다시 쓸 수 있다.
- 원본은 두 배(칸 320px, 발 (160, 268))로 만들어 보관하고, 160px로 줄여 넣는다. 나중에 더 선명한 칸으로 바꿀 때 다시 그리지 않기 위해서다.
- 투명 배경. 그림자와 빛, 바닥은 넣지 않는다. 게임이 따로 그린다.
- 8방향을 모두 그린다. 궁수는 좌우가 다르고 플레이어 그림에는 뒤집기 기능이 없다.
- 대기 자세에서 머리끝은 발에서 108px 안쪽에 둔다. 상투와 활은 넘어도 된다. 어느 동작도 칸 밖으로 나가지 않는다.
- 외곽선은 160px 칸에서 1~1.5px. 옷 무늬는 밑단의 띠 한 줄 정도로 줄인다.
- 검객은 칼을 뽑아 들고 왼쪽 허리에 빈 칼집을 단다. 마을에서 칼집에 넣는 동작은 새로 만들어야 해서 넣지 않는다.

### 만드는 방법 비교

| 방법 | 얼굴과 옷의 닮음 | 8방향·동작의 일관성 | 비용 |
|---|---|---|---|
| **가. 지금의 도구를 공식 디자인으로 다시 쓴다(권장)** | 색, 머리, 갑옷, 실루엣은 맞출 수 있다. 붓 느낌은 레퍼런스보다 단순하다 | 관절을 계산하므로 어긋나지 않는다 | 없음 |
| 나. 이미지 생성 도구로 칸마다 만든다 | 한 장은 높다 | 칸마다 얼굴, 옷, 발 위치가 흔들려 416칸을 손으로 고쳐야 한다 | 도구에 따라 다름 |
| 다. 3D 모형을 만들어 8방향으로 찍는다 | 높음 | 높음 | 모형 제작이 필요하며 이 환경에서 확인하지 않았다 |

가로 정했다. 결과는 `docs/SWORDSMAN_PROTOTYPE.md`와 `docs/ARCHER_PROTOTYPE.md`, 지켜야 할 값은 `docs/CHARACTER_QUALITY.md`에 있다.

### 방향별 기준 그림의 규격과 프롬프트

사용자가 쓰는 도구로 만들 때 쓴다. 1536×1536 또는 가장 가까운 정사각형, 단색 배경, 한 장에 한 사람. 남, 남동, 동, 북동, 북 다섯 장이 필요하고 궁수는 서쪽 세 장도 필요하다. 반드시 원본을 참고 이미지로 함께 넣는다.

검객:

> Same character as the reference image, do not change the face, hair, outfit or colors. Full body, neutral standing pose, facing [south / southeast / east / northeast / north], isometric 2:1 game camera looking down about 30 degrees, orthographic, no perspective. Young stern Korean swordsman, black topknot with hairpin, charcoal headband, black and navy robe, dark scale pauldrons on both shoulders, dark leather bracers and boots, one short strongly curved single-edged Joseon hwando sword with brass pommel, small plain round guard and red tassel. Semi-realistic painted Korean MMORPG style, about 7 heads tall, soft light from upper left. Plain light gray background, no shadow, no text, no logo. Not chibi, not pixel art.

궁수:

> Same character as the reference image, do not change the face, hair, outfit or colors. Full body, neutral standing pose, facing [방향], isometric 2:1 game camera looking down about 30 degrees, orthographic, no perspective. Seasoned Korean archer, tanned square face with short beard, swept-back shoulder-length hair, braided brown headband, dark green coat, brown leather pauldron and chest guard on his left shoulder only, recurve horn bow in left hand, quiver on right hip. No sword, no knife, no scabbard. Semi-realistic painted Korean MMORPG style, about 7 heads tall, soft light from upper left. Plain light gray background, no shadow, no text, no logo. Not chibi, not pixel art.

이 프롬프트로 실제로 만들어 보지는 않았다.

## 바꿀 때 확인할 것

- 단위 시험과 `npm run test:e2e`의 방향, 걷기, 공격, 장비 항목.
- 8방향으로 달릴 때 발이 미끄러지지 않는지, 달리며 공격할 때 허리가 어긋나지 않는지.
- 등급 무기 5종이 손에 맞는지.
- 메모리: 지금 묶음은 궁수 1344×1860, 검객 1280×1600이다. 칸을 두 배로 키우면 약 네 배가 된다.
- 어두운 던전과 밤 배경에서 먹색 검객이 묻히지 않는지. 묻히면 옷을 밝히지 말고 가장자리 빛을 더한다.
