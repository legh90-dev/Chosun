# PROJECT CHOSUN RPG

일제강점기 조선을 모티브로 한 역사 판타지 세계의 2D 쿼터뷰 싱글플레이 액션 RPG.
현재 버전은 **MVP 0.1**로, 궁수가 숲 사냥터에서 이동하며 몬스터를 사냥하는 핵심 플레이를 검증하는 프로토타입이다.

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
| 자동 공격 켜기/끄기 | 자동 버튼 | Q |

자동 공격은 사거리 안에 쏠 수 있는 적이 있을 때만 쏜다. 수동 공격은 적이 없어도 바라보는 방향으로 쏜다.

## 구조

```
src/
  scenes/      BootScene(그래픽 준비), GameScene(월드 표시), UIScene(HUD), ForestView(지형)
  characters/  Player(주인공 규칙), Actor(공통 상태), ActorView(스프라이트 표시)
  combat/      공격과 스킬, 투사체, 대상 선택, 피해 계산
  monsters/    Monster(AI), MonsterSpawner(배치와 재등장)
  systems/     World(게임 진행), 좌표 변환, 충돌, 길찾기, 드롭, 입력
  ui/          막대, 조이스틱, 버튼, 사망 화면
  data/        주인공·몬스터·스킬 수치, 숲 맵
  assets/      그래픽 목록(manifest)과 임시 그래픽
```

- 게임 규칙(`World`, `Player`, `Monster`, `Projectile` 등)은 Phaser를 쓰지 않는다. Scene과 View는 상태를 읽어 그리기만 한다.
- 로직은 타일 단위의 평면 좌표를 쓰고, 그릴 때만 쿼터뷰로 투영한다(`systems/iso.ts`).
- 밸런스는 `data/`의 숫자만 고치면 된다.

## 이미지 교체

모든 그래픽은 코드로 그린 임시 그래픽이다. 실제 이미지로 바꾸려면:

1. 파일을 `public/assets/`에 넣는다.
2. `src/assets/manifest.ts`의 해당 항목에 `url: 'assets/archer.png'`처럼 경로를 적는다.

캐릭터 시트는 96x96px 프레임, 14열 x 8행이며 자세한 규격은 `src/assets/sheetLayout.ts`에 있다.
경로가 없거나 파일을 불러오지 못하면 임시 그래픽이 대신 표시된다.
