# 게임에 든 소리의 출처와 권리

게임에 들어간 소리 파일은 모두 여기에 적는다. 적히지 않은 파일이 있으면 단위 시험(`tests/unit/sound.test.ts`)이 실패한다.

- **만든 방법:** 이 프로젝트에서 직접 합성한 음과 **CC0 1.0**(권리 포기) 녹음을 다듬어 섞었다. 레벨업은 **MIT** 조건의 관현악 녹음(Fluid R3, Frank Wen)을 주재료로 한다. 다른 게임이나 음반의 소리는 쓰지 않았다.
- **CC0 녹음 20개의 이름, 녹음한 사람, 확인한 방법:** `tools/audio/CC0_SOURCES.md`. 15개는 원래 게시물에서, 5개는 데비안 패키지의 권리 기록에서 확인했다.
- **관현악 녹음의 출처와 조건:** `tools/audio/ORCHESTRA_SOURCE.md`. MIT는 저작권 표시를 함께 두어야 하므로 `public/licenses.txt`를 게임과 함께 내보낸다. 지우면 안 된다.
- **쓸 수 있는 범위:** 상업적 이용, 수정, 공개 저장소에서의 재배포가 가능하다. CC0 녹음은 출처 표시가 의무가 아니지만 기록으로 남긴다.
- **만드는 도구:** `tools/audio/sfx_all.py`(효과음), `tools/audio/`의 배경음악 도구. 같은 녹음을 넣으면 같은 파일이 나온다.
- **원본:** `audio/sfx/` (48 kHz, 24비트, 스테레오). 처음 승인된 소리 가운데 지금 쓰는 네 개는 WAV, 나머지는 음질이 그대로인 FLAC이다. 0.17.0-dev.12에서 바꾼 검격·휘두름·레벨업의 앞 원본 일곱 개와 0.17.0-dev.13에서 바꾼 레벨업의 앞 원본(`levelup2_1`)은 `audio/sfx/v1/`에 그대로 두었다.
- **게임용:** `src/assets/audio/` (효과음은 MP3 96 kbps 모노 44.1 kHz).

## 배경음악

| 파일 | 쓰는 곳 | 상태 |
| --- | --- | --- |
| `bgm/cheongun.mp3` | 청운마을 | **30초 견본**을 되풀이한다. 방향은 승인되었고 완성곡은 아직 없다 |

한양, 사냥터, 보스, 로그인 화면의 곡은 아직 없다. 없는 곳에서는 배경음악이 나지 않는다.

## 효과음 47종 75개

| 이름 | 쓰임 | 파일 수 |
| --- | --- | --- |
| `swordsman-orb` | 무형검 방출 | 2 |
| `swordsman-orbhit` | 무형검 적중 | 2 |
| `swordsman-crescent` | 반월참 검풍 | 2 |
| `swordsman-heavy` | 강한 베기 | 3 |
| `swordsman-slash` | 적중 충격과 금속성 검격음 | 4 |
| `swordsman-charge` | 무형검 응축 | 1 |
| `swordsman-swing` | 휘두름과 검풍 | 4 |
| `swordsman-chilswing` | 칠지도 휘두름 | 3 |
| `swordsman-chilhit` | 칠지도 적중 | 4 |
| `archer-fullmoon` | 만월경 | 1 |
| `archer-power` | 이격필살 | 2 |
| `archer-hit` | 화살 명중 | 3 |
| `archer-shoot` | 발사 | 4 |
| `archer-draw` | 활시위 당김 | 2 |
| `common-levelup` | 레벨업 | 1 |
| `common-artup` | 무공 단계 오름(승인 전) | 1 |
| `common-artevolve` | 무공 5단계 첫 진화(승인 전) | 1 |
| `common-artlegend` | 무공 9·10단계 전설의 경지(승인 전) | 1 |
| `common-guard` | 수벽 | 1 |
| `common-hurt` | 내가 맞음 | 2 |
| `common-heal` | 도심경 | 1 |
| `common-travel` | 지역 이동 | 1 |
| `common-dash` | 비천보 | 1 |
| `common-potion` | 물약 | 1 |
| `monster-bossdie` | 보스 처치 | 1 |
| `monster-summon` | 보스 소환 | 1 |
| `monster-boss` | 보스 출현 | 1 |
| `monster-die` | 몬스터 처치 | 3 |
| `monster-slam` | 내려치기 | 1 |
| `monster-roar` | 포효 | 1 |
| `monster-blink` | 순간이동 | 1 |
| `monster-hit` | 몬스터 피격 | 3 |
| `weapon-flame` | 화염 폭발 | 1 |
| `weapon-spark` | 무기 기운 | 1 |
| `item-legend` | 전설 획득 | 1 |
| `item-epic` | 영웅 획득 | 1 |
| `item-rare` | 희귀 획득 | 1 |
| `item-common` | 일반 획득 | 1 |
| `forge-great` | 강화 대성공 | 1 |
| `forge-win` | 강화 성공 | 1 |
| `forge-start` | 강화 시작 | 1 |
| `forge-fail` | 강화 실패(부서지지 않는 실패. 지금 규칙에서는 나지 않는다) | 1 |
| `forge-break` | 장비 파괴 | 1 |
| `ui-buy` | 사고팔기 | 1 |
| `ui-item` | 아이템 이동 | 1 |
| `ui-open` | 창 열기 | 1 |
| `ui-click` | 누르기 | 1 |

사냥터마다 들리는 바람, 새소리, 파도는 파일이 아니라 게임이 그 자리에서 만들어 내는 소리다(`src/systems/ambience.ts`).
