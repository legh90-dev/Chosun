# 효과음에 쓴 CC0 녹음

`tools/audio/sfx.py`와 `sfx_all.py`가 재료로 쓰는 녹음 20개다. 원본 녹음은 저장소에 넣지 않았다.

- 받은 곳: 우분투 저장소의 `sonic-pi-samples_3.2.2~repack-8ubuntu3_all.deb`
- 이용 조건을 확인한 곳: 그 꾸러미 안의 `usr/share/doc/sonic-pi-samples/copyright`. 파일마다 만든 사람, 원래 주소, `License: CC0`가 적혀 있다.
- 같은 꾸러미에서 **CC0라고 적히지 않은 녹음(`perc_swoosh`, `perc_impact1` 등)은 쓰지 않았다.**
- 2026-12-28에 원래 주소(freesound.org)도 확인했다. **15개는 게시 쪽에서 CC0를 직접 확인**했고, 5개는 접속을 거절당해 꾸러미의 기록으로만 확인했다. 원래 쪽이 사라진 녹음은 쓰지 않는다.
- freesound.org와 opengameart.org는 robots.txt에서 자동 도구의 접근을 막는다. 더 확인하거나 받으려면 사람이 직접 해야 한다.
- CC0는 상업적 이용, 고침, 재배포에 허락이나 출처 표시를 요구하지 않는다. 그래도 고마움과 추적을 위해 적어 둔다.

| 녹음 | 만든 사람(연도) | 원래 주소 | 쓴 견본 | CC0 확인 |
| --- | --- | --- | --- | --- |
| `ambi_choir` | 2013 Exsomniel | http://freesound.org/people/Exsomniel/sounds/207809/ | 4, 5 | 꾸러미 기록만 |
| `bd_ada` | 2013 adammusic18 | http://www.freesound.org/people/adammusic18/sounds/208871/ | 1 | 원래 쪽 확인 |
| `drum_bass_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100051/ | 3, 4, 5 | 원래 쪽 확인 |
| `drum_cowbell` | 2009 Neotone | http://freesound.org/people/Neotone/sounds/75338/ | 5 | 원래 쪽 확인 |
| `drum_cymbal_closed` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100053/ | 1 | 원래 쪽 확인 |
| `drum_cymbal_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100056/ | 1, 3, 4, 5 | 원래 쪽 확인 |
| `drum_cymbal_open` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100055/ | 3, 5 | 원래 쪽 확인 |
| `drum_heavy_kick` | 2005 Zajo | http://freesound.org/people/Zajo/sounds/4832/ | 2 | 원래 쪽 확인 |
| `drum_snare_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100058/ | 2, 1, 3 | 꾸러미 기록만 |
| `drum_splash_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100060/ | 3, 4, 5 | 원래 쪽 확인 |
| `drum_tom_lo_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100064/ | 4, 5 | 꾸러미 기록만 |
| `drum_tom_mid_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100066/ | 2, 1, 5 | 꾸러미 기록만 |
| `elec_chime` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13138/ | 4 | 원래 쪽 확인 |
| `elec_cymbal` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13143/ | 1 | 원래 쪽 확인 |
| `elec_triangle` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13147/ | 4 | 꾸러미 기록만 |
| `elec_wood` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13135/ | 2 | 원래 쪽 확인 |
| `perc_bell` | 2014 AlaskaRobotics | http://freesound.org/people/AlaskaRobotics/sounds/221515/ | 5 | 원래 쪽 확인 |
| `perc_snap` | 2010 SoundCollectah | http://www.freesound.org/people/SoundCollectah/sounds/109400/ | 2, 1, 3, 4, 5 | 원래 쪽 확인 |
| `perc_snap2` | 2012 Peram | http://www.freesound.org/people/Peram/sounds/158615/ | 2 | 원래 쪽 확인 |
| `sn_dub` | 2013 Adriak909 | http://freesound.org/people/Adriak909/sounds/173142/ | 3 | 원래 쪽 확인 |

견본 번호(2026-12-29 전체 효과음도 이 녹음만 쓴다): 1 검격, 2 화살 명중, 3 무형검 방출, 4 전설 획득, 5 강화 대성공

```sh
curl -O https://archive.ubuntu.com/ubuntu/pool/universe/s/sonic-pi/sonic-pi-samples_3.2.2~repack-8ubuntu3_all.deb
dpkg-deb -x sonic-pi-samples_*.deb 녹음
python tools/audio/sfx_all.py 녹음/usr/share/sonic-pi/samples 나갈폴더
```
