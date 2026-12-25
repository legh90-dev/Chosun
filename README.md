# PROJECT CHOSUN RPG

일제강점기 조선을 모티브로 한 역사 판타지 세계의 2D 쿼터뷰 싱글플레이 액션 RPG.
현재 버전은 **0.6**으로, 궁수가 다섯 사냥터를 돌며 준보스와 보스를 잡고 무공, 장비, 상점으로 성장한다.

Phaser 3 · TypeScript · Vite

## 실행

```bash
npm install
npm run dev        # 개발 서버 http://localhost:5173 (같은 네트워크의 휴대폰에서도 접속 가능)
npm run build      # 타입 검사 + 빌드 (dist/)
npm run preview    # 빌드 결과 확인 http://localhost:4173
npm test           # 게임 규칙 단위 테스트
npm run test:e2e   # 브라우저 조작 테스트. 먼저 빌드해야 하며 playwright와 Chromium이 필요하다
```

`playwright`는 의존성에 넣지 않았다. 없다면 `npm i --no-save playwright && npx playwright install chromium`으로 준비한다.

## 조작

| 동작 | 모바일 | PC |
| --- | --- | --- |
| 이동(8방향) | 화면 왼쪽을 누르고 끌기 | WASD / 방향키 |
| 공격 | 공격 버튼(누르고 있으면 연사) | Space / J |
| 관통 사격(MP 12, 쿨타임 4초) | 관통 버튼 | K / 1 |
| 장착한 무공 1~3번 칸 | 공격 버튼 둘레의 세 버튼 | 2 / 3 / 4 |
| 자동사냥 켜기/끄기 | 자동 버튼 | Q |
| 캐릭터, 무공, 인벤토리, 상점, 사냥터 | 하단과 오른쪽 위 버튼 | C / T / I / P / M, 닫기 Esc |
| 이웃 사냥터로 이동 | 길 끝의 빛나는 이정표 안에 잠시 서 있기 | 같음 |

메뉴 창은 오른쪽에 붙고 게임은 계속된다. 게임 화면을 누르면 닫힌다. 하단 메뉴에는 캐릭터, 설정(게임을 멈추고 자동사냥과 화면 효과를 바꿈), 전체화면이 있다.

자동사냥을 끈 동안에도 자동 공격은 사거리 안에 쏠 수 있는 적이 있을 때만 쏜다. 수동 공격은 적이 없어도 바라보는 방향으로 쏜다.

### 자동사냥

켜는 순간의 위치가 기준점이 되고, 기준점에서 정해진 거리 안의 가장 가까운 몬스터를 찾아가 사냥한다. 대상이 없으면 범위 안을 순찰한다.
범위를 벗어나면 대상을 포기하고 기준점까지 돌아간 뒤 다시 찾는다. 직접 움직이면 그 조작이 우선하고, 쓰러지면 꺼진다.

기본값은 `src/data/autoHunt.ts`에 있다: 범위 50칸(20/50/100 선택), 가장 가까운 적 우선, 범위 이탈 시 복귀 켜짐. 1칸은 타일 하나다.
규칙은 `src/combat/AutoHunt.ts`, 30분 분량의 반복 테스트는 `tests/unit/autoHunt.test.ts`에 있다.

## 사냥터

| 사냥터 | 추천 레벨 | 입장 레벨 | 준보스 | 보스 |
| --- | --- | --- | --- | --- |
| 초보자의 숲 | 1~10 | 1 | 광폭한 산짐승 | |
| 버려진 마을 | 11~20 | 8 | 원혼의 우두머리 | 원혼의 군주 |
| 안개 계곡 | 21~30 | 17 | 독안개 산귀 | |
| 검은 숲 | 31~40 | 26 | 산군 | |
| 폐허가 된 사찰 | 41~50 | 36 | 나찰 | 폐허의 수호령 |

- 사냥터는 `data/zones.ts`의 `ZONES` 한 항목이다. 지형, 몬스터의 비중과 깊이, 준보스 확률, 배경색을 적으면 `createZoneMap()`이 80x80칸 맵을 만든다. 같은 자료로 지면 그림도 그린다.
- 새 사냥터를 더하려면 `ZONES`에 항목을, `tools/art/ground.js`의 `PALETTES`에 색을 더한 뒤 `node tools/art/build.mjs ground:<사냥터>`와 `node tools/art/pack.mjs`를 실행한다.
- 준보스는 시간이 아니라 사냥한 수로 굴린다. `minKills`만큼 잡은 뒤부터 한 마리마다 `chance`로 나타나고, 한 번에 하나만 있으며, 사라진 뒤 `cooldownSec` 동안은 나오지 않는다(`systems/BossDirector.ts`). 보스는 준보스를 `midBossKills`번 잡은 뒤 그 자리에 대신 나온다.
- 자동사냥은 준보스를 먼저 노린다. HP가 30%보다 낮아지면 물러나고, 세 번 물러난 보스는 포기하고 일반 사냥으로 돌아간다. 둘 다 설정의 보스 탭에서 끌 수 있다.
- 드롭 확률은 몬스터마다 `data/loot.ts`의 `DROPS`에 있다. 적힌 확률은 서로 독립이다.

## 성장 시스템

| 시스템 | 규칙 | 수치 |
| --- | --- | --- |
| 무공 10종(액티브 6, 패시브 4) | `combat/SkillSystem.ts`, `characters/SkillBook.ts` | `data/skills.ts` |
| 장비, 가방 | `characters/Inventory.ts`, `systems/actions.ts` | `data/items.ts`, `data/stats.ts` |
| 전리품 | `systems/World.ts` | `data/loot.ts` |
| 무기 특수 효과 | `combat/WeaponEffects.ts` | `data/weaponEffects.ts` |
| 상점 | `systems/Shop.ts` | `data/shop.ts`(진열, 확률, 갱신 주기) |
| 저장 | `systems/save.ts` | |

- 무공은 비법서로 익히고 액티브 세 칸, 패시브 세 칸에 나누어 장착한다. 패시브는 장착한 동안 늘 적용된다. 새 무공은 `SKILLS`에 한 항목을 더하고, 효과는 `SkillEffect`의 종류에서 고른다. 기존의 관통 사격은 칸을 쓰지 않는 기본 기술로 따로 남아 있다.
- 숙련도는 정상 사용, 적중, 추가 대상 순으로 오르고 한 번에 오르는 양에 상한이 있다. `[시작, 대성]`으로 적은 값이 숙련도에 비례해 바뀐다.
- 자동사냥은 회복, 이동, 방어, 광역, 공격 순으로 조건(`AUTO_SKILL`)을 확인하고, 쓸 것이 없으면 기본 공격을 한다. 직접 공격하거나 무공을 누르면 끼어들지 않는다.
- 최종 능력치 = (레벨 + 장비 + 패시브 가산) x 패시브 비율. 레벨, 장비, 패시브가 바뀌면 `Player.refreshStats()`로 다시 계산한다.
- 장비의 `appearanceId`는 겉모습(`GEAR_SHEETS`), `weaponEffect`는 특수 효과를 가리킨다. 특수 효과는 기본 공격이 맞았을 때만 일어나고, 그 피해로 다시 일어나지 않는다.
- 강화는 아직 없다. 장비마다 `enhancementLevel`(0), `enhancementMaxLevel`(10), `enhancementBonus`(단계당 5%)가 준비되어 있고 능력치 계산과 저장에 이미 반영된다.

### 저장

브라우저의 `localStorage`(`chosun-rpg-save`)에 5초마다, 그리고 거래하거나 창을 닫을 때 저장한다. 같은 기기의 같은 브라우저에서만 이어진다.
현재 버전은 2이고 0.4.0의 기록(버전 1)을 이어 받는다.
구조를 바꿀 때는 `SAVE_VERSION`을 올리고 `MIGRATIONS`에 변환 함수를 더한다. 잘못된 항목은 기본값으로 바꾸고, 읽지 못하는 기록은 `chosun-rpg-save-broken`에 남긴다.

## 구조

```
src/
  scenes/      BootScene(그래픽 준비), GameScene(월드 표시), UIScene(HUD),
               ZoneView(지형), CombatEffects(이펙트), FloatingText(피해 숫자)
  characters/  Player(주인공 규칙), Actor(공통 상태), ActorView(본체와 장비를 겹쳐 표시)
  combat/      공격과 스킬, 자동사냥, 투사체, 대상 선택, 피해 계산
  monsters/    Monster(AI), MonsterSpawner(배치와 재등장)
  systems/     World(게임 진행), 좌표 변환, 충돌, 길찾기, 드롭, 입력, 화면 배율, 설정
  ui/          막대, 조이스틱, 버튼, 미니맵, 설정 창, 사망 화면
  ui/menu/     캐릭터·무공·인벤토리·상점 창(HTML)
  data/        주인공·몬스터·무공·아이템·상점 수치, 사냥터와 맵 생성
  assets/      그래픽 목록(manifest/), 시트 규격(sheetLayout), 임시 그래픽(placeholder/)
art/           원본 그림
public/assets/ 원본을 묶어 만든 아틀라스(직접 고치지 않는다)
tools/art/     그 이미지를 그리는 도구. 게임 빌드에는 들어가지 않는다
```

- 게임 규칙(`World`, `Player`, `Monster`, `Projectile` 등)은 Phaser를 쓰지 않는다. Scene과 View는 상태를 읽어 그리기만 한다.
- 로직은 타일 단위의 평면 좌표를 쓰고, 그릴 때만 쿼터뷰로 투영한다(`systems/iso.ts`).
- 밸런스는 `data/`의 숫자만 고치면 된다.

## 이미지

원본 그림은 `art/`에 있고 모두 `tools/art/`가 캔버스에 직접 그린 2D 그림이다. 외부 리소스는 쓰지 않았다.
게임은 원본이 아니라, 투명한 여백을 잘라 묶은 아틀라스(`public/assets/`)를 불러온다. 위치표는 `src/assets/atlas.json`이다.

| 종류 | 목록 | 원본 | 아틀라스 |
| --- | --- | --- | --- |
| 캐릭터, 장비 | `src/assets/manifest/characters.ts` | `art/characters/` | `archer.webp` |
| 몬스터 | `manifest/monsters.ts` | `art/monsters/` | 종류마다 한 장 |
| 배경, 이펙트, UI | `manifest/{environment,effects,ui}.ts` | `art/{environment,effects,ui}/` | `world.webp` |
| 지면 | `src/assets/ground.ts` | `art/ground/<사냥터>/` | `ground/` (조각별 파일) |

### 교체

1. `art/`에서 같은 이름의 파일을 덮어쓴다. 일반 이미지는 해상도가 달라도 목록에 적힌 크기로 표시된다.
2. `node tools/art/pack.mjs`로 다시 묶는다.

묶지 않고 시험해 보려면 목록의 해당 항목에 `url`을 적는다. 그 파일을 따로 불러와 아틀라스보다 우선한다.
파일이 없거나 읽지 못하면 임시 그래픽이 대신 표시되고 게임은 계속 실행된다.

### 캐릭터 시트 규격

- 프레임 160x160px, 16열 x 16행(2560x2560px). 발의 위치는 프레임 안의 (80, 134)
- 방향 8개: E, SE, S, SW, W, NW, N, NE 순서. 한 방향이 두 줄(32칸)을 쓴다
- 한 방향의 칸: 대기 0-3, 이동 4-11, 공격 12-17, 스킬 18-23, 피격 24-25, 사망 26-31
- 장비 시트(`GEAR_SHEETS`)도 규격이 같다. 몸에 가려지는 부분을 비워 두면 본체 위에 그대로 겹쳐진다

### 다시 그리기

```bash
node tools/art/build.mjs              # 전체
node tools/art/build.mjs archer props # 일부만
node tools/art/pack.mjs               # 그린 뒤에는 반드시 다시 묶는다
```

`src/data/zones.ts`의 지형을 바꿨다면 `node tools/art/build.mjs ground:<사냥터>`로 지면을 다시 그려야 배경과 충돌이 맞는다.

## 성능

- 사냥터의 그림은 들어갈 때 불러오고 떠나면 내린다. 지면은 화면 둘레의 조각만 메모리에 둔다.
- 화면에서 먼 몬스터는 그리지 않고, 배경 물체는 화면 둘레의 것만 이미지를 빌려 쓴다.
- 저사양 모드(설정의 성능 탭)는 풀, 꽃 같은 장식을 빼고 입자를 절반으로 줄인다.
- 설정의 성능 탭이나 키보드 `` ` ``로 성능 모니터를 켠다(개발자용).
- 화질이 자동이면 시작 직후 프레임을 재서 50fps에 못 미칠 때만 캔버스 해상도를 단계적으로 낮춘다. 낮춰도 나아지지 않으면 되돌린다(`src/systems/viewport.ts`).
- 새 그림은 `addImage`, `addRect`, `setImage`로 만든다. 아틀라스를 함께 써야 그리기 호출이 늘지 않는다. 매 프레임 갱신되는 화면에 `Graphics`를 쓰지 않는다.
- 안드로이드에서 Phaser는 텍스처를 한 장씩만 쓰는 방식으로 그린다. 텍스처를 번갈아 쓰면 그때마다 그리기 호출이 하나씩 늘어난다.
