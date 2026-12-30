# 사운드 리뉴얼 v1.0 — 1단계 보고서

- 작성 2026-12-28 (UTC). 기준은 개발판 `14781ad` (v0.15.9-dev.1).
- 이 단계에서는 **조사와 계획만** 했다. 게임 코드, 운영, DB는 바꾸지 않았고 음원도 넣지 않았다.
- 새 음원은 아직 **하나도 확보하지 않았다**. 아래 목록은 만들어야 할 것의 목록이다.

## 1. 핵심 결과

1. **음원 파일이 없다.** 지금 나는 소리는 모두 `src/systems/sound.ts`가 그 자리에서 합성한다(효과음 17종, 배경 환경음 9종). 그러므로 "교체"가 아니라 거의 **새로 만드는 일**이다.
2. **BGM이 없다.** 지역마다 바람, 새, 파도 같은 환경음만 난다.
3. **궁수에게 전투 소리가 없다.** 활시위, 발사, 명중 소리가 모두 없다.
4. **일반 몬스터의 피격과 사망, 레벨업, 내가 맞는 소리, UI 소리도 없다.**
5. 음량 조절이 없고 "효과음 켜짐/꺼짐" 하나뿐이다.

숲에서 자동사냥을 60초씩 돌려 잰 값이다(새 캐릭터, 개발용 빌드).

| 60초 동안 | 검객 | 궁수 |
| --- | --- | --- |
| 몬스터를 맞힘 | 77회 | 86회 |
| 처치 | 33마리 | 30마리 |
| 레벨업 | 10회 | 10회 |
| 전투 소리 | 휘두름 68회뿐 | **0회** |

## 2. 지금의 구조

### 파일

| 파일 | 하는 일 |
| --- | --- |
| `src/systems/sound.ts` | 전부. `unlockSound`, `play`, `setAmbience`, `tickAmbience`, `pauseSound` |
| `src/systems/settings.ts` | `sound: true/false`를 브라우저의 `chosun-rpg-settings`에 저장 |
| `src/ui/SettingsPanel.ts` | 설정의 "소리" 탭. 항목은 "효과음" 하나 |
| `src/scenes/GameScene.ts` | 소리 호출의 대부분 |
| `src/scenes/SwordOrbs.ts`, `src/ui/menu/ForgeView.ts`, `PedlarView.ts` | 무형검, 강화, 보따리상 |

BGM 파일과 SFX 파일 목록은 둘 다 **없음**이다.

### 효과음 17종이 쓰이는 곳

| 소리 | 언제 |
| --- | --- |
| `swing` / `heavySwing` | 검객의 평타 / 일섬, 연환검, 반월참 등 강한 베기 |
| `orbCharge` / `orbShot` / `orbHit` | 무형검 모으기 / 쏘기 / 명중. `orbHit`은 **강화 실패**에도 쓴다 |
| `explosion` / `fang` | 무기의 화염 폭발 / 그 밖의 무기 효과 |
| `slam` / `roar` / `blink` | 몬스터의 내려치기 / 포효 / 순간이동. `slam`은 **강화 시작**에도 쓴다 |
| `bossSpawn` / `bossSummon` / `bossDeath` | 보스 출현 / 주문서 소환 / 처치 |
| `loot` / `greatLoot` | 귀한 아이템(하위 등급은 소리 없음). `loot`는 보따리상 구매, `greatLoot`는 **강화 성공**에도 쓴다 |
| `drink` / `travel` | 물약 / 지역 이동 |

### 요청한 항목별 상태

| 항목 | 지금 |
| --- | --- |
| 지역별 BGM 전환 | BGM 없음. 지역 자료의 `look.sound`로 환경음만 바꾸며, `showZone()`에서 정한다 |
| 검객 공격과 무공 | 휘두름과 무형검만 있음. **맞는 소리는 무형검에만** 있음 |
| 궁수 공격과 무공 | **없음** |
| 몬스터 피격, 사망 | 보스 처치만 있음 |
| 아이템, 강화 | 있으나 다른 소리를 빌려 씀 |
| UI 클릭, 메뉴, 인벤토리 | **없음** |
| 로그인, 캐릭터 선택 | **없음**. 게임에 들어간 뒤에야 오디오를 켠다 |
| 모바일 초기화 | 첫 터치 때 `AudioContext`를 만들거나 깨운다. 방식은 맞다 |
| 백그라운드 | 화면이 숨으면 멈추고 돌아오면 이어진다 |
| 자동 시험 | 소리에 관한 시험이 **없음** |

### 고쳐야 할 점

- **오디오 장치를 두 개 만든다.** Phaser가 쓰지 않는 것을 하나 만들고, 게임이 또 하나 만든다(두 직업 모두에서 확인).
- 설정 저장이 켜짐/꺼짐 값만 읽는다. 음량 숫자를 넣으면 다시 접속할 때 버려진다.
- 서버 없는 빌드의 검사(`vite.config.ts`)가 `mp3`, `ogg`만 음원으로 안다. 다른 형식을 쓰려면 함께 고친다.
- 소리마다 0.08초 간격 제한만 있고, 동시에 나는 수의 제한은 없다.

## 3. 개선안

### AudioManager

Phaser의 사운드 기능은 지금 전혀 쓰지 않는다. 그대로 끄고, 이미 있는 Web Audio 방식을 넓혀 `src/audio/`에 한 곳으로 모은다.

```
전체(음소거)
 ├─ BGM 음량   ← 곡 A / 곡 B (겹쳐서 바꿈)
 └─ 효과음 음량 ← 효과음, 환경음
```

| 요구 | 방법 |
| --- | --- |
| BGM 전환 | 두 곡을 1.5초 겹쳐 하나는 줄이고 하나는 키운다. 같은 곡이면 끊지 않는다 |
| BGM 메모리 | 통째로 풀지 않고 **흘려서** 재생한다. 90초 스테레오를 통째로 풀면 한 곡에 약 32 MB가 든다 |
| 이음새 | 끝나기 전에 같은 곡을 겹쳐 시작한다 |
| 중복 제어 | 소리마다 최소 간격과 동시 재생 수를 두고, 전체는 24개로 막는다 |
| 피로도 | 변형 2~4개를 바로 앞의 것을 빼고 고르고, 높이를 ±4%, 크기를 조금씩 흔든다 |
| 누적 방지 | 끝난 소리는 바로 떼어 내고, 살아 있는 수를 시험에서 잰다 |
| 음소거와 음량 | 음량 조절은 모두 `GainNode`로 한다. iPhone은 재생기 자체의 음량을 코드로 바꿀 수 없다 |
| 로딩 실패 | 그 소리만 조용히 건너뛴다. 게임은 기다리지 않는다 |
| 불러오기 | 효과음은 직업에 필요한 것만, BGM은 그 지역에 갈 때 |
| 백그라운드 | 지금 방식을 넓혀 BGM도 멈추고 이어 간다 |

### BGM이 정해지는 순서

1. 보스가 살아 있음 → 보스
2. 청운마을 → 마을 / 한양의 다섯 구역(종로, 숭례문, 한강 나루, 육조거리, 훈련원) → 한양. 한양 안에서 옮겨 다닐 때는 곡을 끊지 않는다
3. 그 밖의 사냥터 → 사냥
4. 로그인과 캐릭터 선택 → 메뉴

보스 곡은 최소 8초를 유지해 금방 죽여도 어지럽지 않게 한다. 브라우저 규칙 때문에 로그인 화면의 곡은 **첫 터치 뒤에** 시작한다.

### 궁수의 발사음을 거는 곳

발사를 알리는 이벤트가 없지만 만들지 않아도 된다. 화면이 새 화살을 그리는 곳(`syncShots`)에서 소리를 내면 **전투 코드를 건드리지 않는다.** 명중과 사망은 이미 있는 `damage`, `monsterDeath` 이벤트를 쓴다.

### 설정 화면

지금의 "소리" 탭에 세 줄을 둔다: BGM 음량(0~100, 10단위), 효과음 음량, 전체 음소거. 전에 효과음을 꺼 둔 이용자는 **효과음 0**으로 이어받는다. 저장은 지금처럼 기기에 하므로 서버와 DB는 바뀌지 않는다.

### 형식과 용량

| | 형식 | 이유 |
| --- | --- | --- |
| BGM | MP3, 44.1 kHz 스테레오, 128 kbps | 오래된 iPhone에서도 재생된다. OGG는 [caniuse](https://caniuse.com/vorbis) 기준 iOS 18.4부터 온전히 지원 |
| SFX | MP3, 모노, 96 kbps (원본 WAV는 따로 보관) | 같은 이유. 앞의 무음은 잘라 낸다 |

예상 용량은 BGM 다섯 곡 약 8 MB, 효과음 1 MB 미만이다(계산값). 지금 빌드는 78 MB다. 폴더는 `src/assets/audio/bgm`, `sfx/…`를 권한다. 빌드가 파일 이름에 고유 번호를 붙여 옛 파일이 남는 문제를 막는다.

## 4. 고증 기준

- [한국민족문화대백과 "악기"](https://encykorea.aks.ac.kr/Article/E0034447): 거문고, 가야금, 대금은 고유 악기이고 피리, 장구, 해금은 일찍 들어와 국악기로 자리 잡았다. 조선의 군례에는 금(金), 고(鼓), 각(角) 계열과 태평소를 썼다. → 요청한 악기는 모두 쓸 수 있고, 보스 곡에는 **태평소와 나각**을 더하는 것을 권한다.
- 퉁소, 칠현금, 생황, 양금은 풍류방에 조선 후기에 들어왔다고 한다. 양금은 쓰지 않는다.
- 산조와 판소리의 가락을 1479년에 쓸 수 있는지는 **고증 미확인**이다. 확인하기 전에는 생성할 때 "sanjo"라는 말을 쓰지 않는다.
- 보스 곡의 오케스트라는 시대에 없던 **창작 연출**이다. 국악기를 앞에, 오케스트라는 뒤에 둔다.
- 다른 나라 악기(샤미센, 고토, 샤쿠하치, 얼후, 고쟁)로 들리면 다시 만든다. 생성 도구가 자주 섞는다.

## 5. 필요한 음원과 생성 프롬프트

도구가 영어를 더 잘 알아들어 프롬프트는 영어로 적었다.

### BGM 다섯 곡

모두 끝에 붙인다: `instrumental only, no vocals, authentic Korean traditional instruments, no shamisen, no koto, no shakuhachi, no erhu, no guzheng, no modern drum kit, no EDM, seamless loop, no fade in, no fade out`

| 파일 | 길이 | 프롬프트 |
| --- | --- | --- |
| `bgm/village` 청운마을 | 100~120초 | `Peaceful and mystical Korean mountain village theme, breathy daegeum bamboo flute melody, gentle gayageum plucking, soft janggu in slow 12/8, 66 bpm, pentatonic, dawn mist, quiet excitement of a first adventure, sparse arrangement, warm` |
| `bgm/city` 한양 | 100~120초 | `Grand and antique royal capital of early Joseon Korea, expressive haegeum lead, deep geomungo ostinato, daegeum counter melody, stately court-like percussion, 76 bpm, dignified, wide space, bustling market street under a great bell pavilion` |
| `bgm/hunting` 사냥터 | 120~150초 | `Korean wuxia hunting ground, low geomungo riff, dark piri phrases, restrained tense buk and janggu groove, 96 bpm, focused and hypnotic, low melodic density, no big climax, not tiring on long repeat` |
| `bgm/boss` 보스 | 80~100초 | `Epic Korean martial arts boss battle, thunderous daebuk war drums, crashing jing gong, piercing taepyeongso and frantic haegeum, low brass and string orchestra in the background, 138 bpm, minor pentatonic, relentless, heroic danger` |
| `bgm/menu` 메뉴 | 40~60초 | `Short iconic main theme for a Joseon Korea martial arts game, one memorable daegeum motif answered by gayageum, a single deep jing strike, distant buk, 72 bpm, mysterious and noble` |

메뉴의 주선율을 마을, 한양, 보스에 조금씩 넣으면 한 게임의 음악으로 들린다. 도구가 허락하면 메뉴를 **먼저** 만들고 그것을 바탕으로 나머지를 만든다.

### 효과음 (32종, 변형까지 55개)

모두 끝에 붙인다: `single isolated sound effect, dry, no music, no voice, starts immediately`

| 파일 | 변형 | 길이 | 프롬프트 |
| --- | --- | --- | --- |
| `swordsman/slash` 평타 | 4 | 0.3초 | `fast curved steel saber swing, sharp air cut, light metallic ring` |
| `swordsman/heavy` 강한 베기 | 3 | 0.5초 | `powerful two-handed saber slash, deep whoosh, steel resonance` |
| `swordsman/wind` 검풍 (반월참) | 2 | 0.7초 | `wide crescent sword energy wave, rushing wind blade` |
| `swordsman/hit` 베기 명중 | 4 | 0.25초 | `blade cutting impact on hide, weighty thud, no gore` |
| `swordsman/charge` 무형검 응축 | 1 | 0.45초 | `inner energy gathering, rising airy hum, tension building` |
| `swordsman/orb` 무형검 방출 | 2 | 0.7초 | `massive invisible sword energy released, shockwave, deep boom with airy tail` |
| `swordsman/orbhit` 무형검 명중 | 2 | 0.7초 | `energy blade explosion impact, sub bass punch, glittering debris` |
| `archer/draw` 활시위 | 2 | 0.4초 | `traditional horn bow being drawn, creaking tension, string stretch` |
| `archer/shoot` 발사 | 4 | 0.3초 | `traditional Korean horn bow release, crisp string twang, arrow whoosh` |
| `archer/hit` 명중 | 3 | 0.25초 | `arrow striking target, short solid thunk` |
| `archer/heavy` 이격필살 | 2 | 0.6초 | `extremely powerful arrow release, thunder-like string snap, piercing air` |
| `archer/burst` 만월경 | 1 | 0.8초 | `circular energy burst like a full moon, resonant shockwave, shimmering tail` |
| `common/guard` 수벽 | 1 | 0.6초 | `water-like energy barrier forming, smooth liquid swell` |
| `common/dash` 비천보 | 1 | 0.35초 | `quick light-footed martial arts dash, cloth and wind` |
| `common/heal` 도심경 | 1 | 0.8초 | `calm healing breath of energy, soft warm bell shimmer` |
| `common/hurt` 내가 맞음 | 2 | 0.3초 | `heavy blunt body impact, no voice` |
| `common/levelup` | 1 | 1.6초 | `triumphant level up, rising gayageum glissando ending with bright bell and drum hit` |
| `common/potion` | 1 | 0.5초 | `quick drink from a small ceramic bottle` |
| `common/travel` | 1 | 1.0초 | `mystical scene transition, soft wind sweep, distant bell` |
| `monster/hit` 피격 | 3 | 0.2초 | `small dull creature body hit, soft` |
| `monster/die` 사망 | 3 | 0.6초 | `creature collapsing, spirit dissolving into air, soft, no scream` |
| `monster/slam`, `monster/roar` | 1씩 | 0.8초 | `giant ground slam, earth crack` / `huge mythical beast roar, deep` |
| `monster/boss` 보스 등장 | 1 | 2.5초 | `ominous boss arrival, great gong strike, war drum roll, low growl` |
| `item/pickup`, `item/rare` | 1씩 | 0.4 / 1.6초 | `small coin and cloth pickup` / `precious item reveal, rising gayageum sparkle with bronze bell` |
| `forge/start`, `forge/win`, `forge/fail` | 1씩 | 0.6 / 1.6 / 0.8초 | `blacksmith hammer strike on hot iron, sparks` / `perfect forging success, ringing steel, bright bell flourish` / `dull cracked metal clank, fading steam hiss` |
| `ui/click`, `ui/open`, `ui/item` | 1씩 | 0.08 / 0.25 / 0.2초 | `soft wooden tap` / `paper scroll unrolling` / `light cloth and wood item move` |

일반 아이템, 골드, 경험치는 1분에 30번 넘게 얻으므로 소리를 내지 않는 지금 방식을 유지하는 것을 권한다.

## 6. 음원을 구하는 길과 권리

**저장소가 공개라는 점이 중요하다.** 올린 음원은 누구나 내려받을 수 있으므로 "게임에 넣는 것"만 허락하고 파일의 재배포를 막는 음원은 쓸 수 없다.

| 길 | 비용 | 상업적 이용 | 판단 |
| --- | --- | --- | --- |
| **직접 합성·연주 제작** | 0원 | 권리 문제가 가장 적다 | 효과음에 알맞다. BGM은 진짜 국악기의 숨결을 따라가기 어렵다 |
| CC0 효과음 ([Kenney](https://kenney.nl/assets/rpg-audio) 등) | 0원 | CC0라 가능하고 출처 표시도 선택 | 타격, 천, 나무, UI의 재료로 좋다. 국악기는 확인하지 못했다 |
| 국립국악원 공개 음원 | 0원 | **미확인**. 자료마다 공공누리 유형이 다르고 2·4유형은 상업 불가, 3·4유형은 변형 불가 | 받을 자료의 유형을 하나씩 확인해야 한다 |
| 음악 생성 도구 (예: Suno) | 유료 필요 | [무료로 만든 곡은 비상업용만](https://help.suno.com/en/articles/2416769), 구독 중 만든 곡은 상업 이용 가능. 나중에 구독해도 전에 만든 곡에는 적용되지 않는다 | BGM 품질을 빨리 얻는 길. 구독은 승인이 필요하다. 공개 저장소에 두어도 되는지는 **미확인** |
| 효과음 생성 도구 (예: ElevenLabs) | 유료 권장 | 무료 이용의 상업 허용 여부가 공식 문서끼리 다르다([도움말](https://help.elevenlabs.io/hc/en-us/articles/13313564601361), [효과음 안내](https://elevenlabs.io/sound-effects/commercial)) | 무료로 만든 것은 쓰지 않는다 |

확보한 음원은 `docs/AUDIO_CREDITS.md`에 파일, 만든 방법, 받은 주소, 날짜, 이용 조건을 한 줄씩 적고, 적히지 않은 음원이 있으면 시험이 실패하게 한다.

## 7. 다음 단계

| 단계 | 할 일 | 끝났다고 볼 조건 |
| --- | --- | --- |
| 2 | 음원 확보, 자르기, 음량 맞춤, 권리 기록 | 목록의 파일이 실제로 있고 모두 권리가 적힘 |
| 3 | AudioManager, 설정 화면 | 음량, 음소거, 다시 접속, 로딩 실패, 옛 설정 이어받기 시험 |
| 4 | 이벤트 연결 | 직업별 무공, 피격, 사망, 강화, 보스, UI에서 소리가 나는지 시험 |
| 5 | 전체 회귀, 30분 사냥 | 살아 있는 소리 수와 메모리가 늘지 않음 |

바뀔 코드(예정): `src/audio/`(새로), `systems/sound.ts`(옮긴 뒤 삭제), `systems/settings.ts`, `ui/SettingsPanel.ts`, `main.ts`, `scenes/GameScene.ts`, `SelectScene.ts`, `SwordOrbs.ts`, `ui/menu/ForgeView.ts`, `PedlarView.ts`, `GameMenu.ts`, `vite.config.ts`. 전투, 성장, 저장, 서버는 바꾸지 않는다.

실제 귀로 듣는 판단과 휴대폰 스피커에서의 크기는 자동 시험으로 알 수 없으므로 직접 들어 봐야 한다.
