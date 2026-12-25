# PROJECT CHOSUN RPG

일제강점기 조선을 모티브로 한 역사 판타지 세계의 2D 쿼터뷰 싱글플레이 액션 RPG.
현재 버전은 **MVP 0.2**로, 궁수가 숲 사냥터에서 몬스터를 사냥하는 핵심 플레이(0.1)에 새 그래픽과 HUD를 입혔다.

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
| 자동사냥 켜기/끄기 | 자동 버튼 | Q |

하단 메뉴에는 캐릭터(능력치), 설정(게임을 멈추고 자동사냥과 화면 효과를 바꿈), 전체화면이 있다.

자동사냥을 끈 동안에도 자동 공격은 사거리 안에 쏠 수 있는 적이 있을 때만 쏜다. 수동 공격은 적이 없어도 바라보는 방향으로 쏜다.

### 자동사냥

켜는 순간의 위치가 기준점이 되고, 기준점에서 정해진 거리 안의 가장 가까운 몬스터를 찾아가 사냥한다. 대상이 없으면 범위 안을 순찰한다.
범위를 벗어나면 대상을 포기하고 기준점까지 돌아간 뒤 다시 찾는다. 직접 움직이면 그 조작이 우선하고, 쓰러지면 꺼진다.

기본값은 `src/data/autoHunt.ts`에 있다: 범위 50칸(20/50/100 선택), 가장 가까운 적 우선, 범위 이탈 시 복귀 켜짐. 1칸은 타일 하나다.
규칙은 `src/combat/AutoHunt.ts`, 30분 분량의 반복 테스트는 `tests/unit/autoHunt.test.ts`에 있다.

## 구조

```
src/
  scenes/      BootScene(그래픽 준비), GameScene(월드 표시), UIScene(HUD),
               ForestView(지형), CombatEffects(이펙트), FloatingText(피해 숫자)
  characters/  Player(주인공 규칙), Actor(공통 상태), ActorView(본체와 장비를 겹쳐 표시)
  combat/      공격과 스킬, 자동사냥, 투사체, 대상 선택, 피해 계산
  monsters/    Monster(AI), MonsterSpawner(배치와 재등장)
  systems/     World(게임 진행), 좌표 변환, 충돌, 길찾기, 드롭, 입력, 화면 배율, 설정
  ui/          막대, 조이스틱, 버튼, 미니맵, 캐릭터·설정 창, 사망 화면
  data/        주인공·몬스터·스킬 수치, 숲 맵
  assets/      그래픽 목록(manifest/), 시트 규격(sheetLayout), 임시 그래픽(placeholder/)
public/assets/ 게임에 쓰는 이미지
tools/art/     그 이미지를 그리는 도구. 게임 빌드에는 들어가지 않는다
```

- 게임 규칙(`World`, `Player`, `Monster`, `Projectile` 등)은 Phaser를 쓰지 않는다. Scene과 View는 상태를 읽어 그리기만 한다.
- 로직은 타일 단위의 평면 좌표를 쓰고, 그릴 때만 쿼터뷰로 투영한다(`systems/iso.ts`).
- 밸런스는 `data/`의 숫자만 고치면 된다.

## 이미지

`public/assets/`의 이미지는 모두 이 저장소의 `tools/art/`가 캔버스에 직접 그린 2D 그림이다. 외부 리소스는 쓰지 않았다.

이미지 목록은 종류별로 나뉘어 있어 따로 바꿀 수 있다.

| 종류 | 목록 | 파일 |
| --- | --- | --- |
| 캐릭터, 장비 | `src/assets/manifest/characters.ts` | `public/assets/characters/` |
| 몬스터 | `manifest/monsters.ts` | `monsters/` |
| 배경 | `manifest/environment.ts` | `environment/` |
| 이펙트 | `manifest/effects.ts` | `effects/` |
| UI | `manifest/ui.ts` | `ui/` |

### 교체

같은 이름의 파일을 덮어쓰거나, 목록에서 해당 항목의 `url`을 바꾼다. 일반 이미지는 해상도가 달라도 목록에 적힌 크기로 표시된다.
파일이 없거나, 읽지 못하거나, 시트의 칸 수가 맞지 않으면 임시 그래픽이 대신 표시되고 게임은 계속 실행된다.

### 캐릭터 시트 규격

- 프레임 160x160px, 16열 x 16행(2560x2560px). 발의 위치는 프레임 안의 (80, 134)
- 방향 8개: E, SE, S, SW, W, NW, N, NE 순서. 한 방향이 두 줄(32칸)을 쓴다
- 한 방향의 칸: 대기 0-3, 이동 4-11, 공격 12-17, 스킬 18-23, 피격 24-25, 사망 26-31
- 장비 시트(`GEAR_SHEETS`)도 규격이 같다. 몸에 가려지는 부분을 비워 두면 본체 위에 그대로 겹쳐진다

### 다시 그리기

```bash
node tools/art/build.mjs              # 전체
node tools/art/build.mjs archer props # 일부만
```

`src/data/forestMap.ts`의 지형을 바꿨다면 `ground`를 다시 그려야 배경과 충돌이 맞는다.
