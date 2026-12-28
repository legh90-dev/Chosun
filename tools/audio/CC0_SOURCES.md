# 효과음에 쓴 CC0 녹음

`tools/audio/sfx.py`가 재료로 쓰는 녹음 23개다. 원본 녹음은 저장소에 넣지 않았다.

- 받은 곳: 우분투 저장소의 `sonic-pi-samples_3.2.2~repack-8ubuntu3_all.deb`
- 이용 조건을 확인한 곳: 그 꾸러미 안의 `usr/share/doc/sonic-pi-samples/copyright`. 파일마다 만든 사람, 원래 주소, `License: CC0`가 적혀 있다.
- 같은 꾸러미에서 **CC0라고 적히지 않은 녹음(`perc_swoosh`, `perc_impact1` 등)은 쓰지 않았다.**
- 원래 주소(freesound.org)는 이 작업 환경에서 열리지 않아 **직접 확인하지 못했다(미확인).** 아래 주소는 꾸러미의 기록을 옮긴 것이다.
- CC0는 상업적 이용, 고침, 재배포에 허락이나 출처 표시를 요구하지 않는다. 그래도 고마움과 추적을 위해 적어 둔다.

| 녹음 | 만든 사람(연도) | 원래 주소 | 쓴 견본 |
| --- | --- | --- | --- |
| `ambi_choir` | 2013 Exsomniel | http://freesound.org/people/Exsomniel/sounds/207809/ | 4, 5 |
| `bass_hit_c` | 2013 oceanictrancer | http://freesound.org/people/oceanictrancer/sounds/211614/ | 3 |
| `bd_ada` | 2013 adammusic18 | http://www.freesound.org/people/adammusic18/sounds/208871/ | 1 |
| `drum_bass_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100051/ | 3, 4, 5 |
| `drum_cowbell` | 2009 Neotone | http://freesound.org/people/Neotone/sounds/75338/ | 5 |
| `drum_cymbal_closed` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100053/ | 1 |
| `drum_cymbal_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100056/ | 1, 3, 4, 5 |
| `drum_cymbal_open` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100055/ | 3, 5 |
| `drum_heavy_kick` | 2005 Zajo | http://freesound.org/people/Zajo/sounds/4832/ | 2 |
| `drum_snare_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100058/ | 1, 2, 3 |
| `drum_splash_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100060/ | 3, 4, 5 |
| `drum_tom_lo_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100064/ | 4, 5 |
| `drum_tom_mid_hard` | 2010 menegass | http://www.freesound.org/people/menegass/sounds/100066/ | 1, 2, 5 |
| `elec_chime` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13138/ | 4 |
| `elec_cymbal` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13143/ | 1 |
| `elec_triangle` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13147/ | 4 |
| `elec_wood` | 2005 looppool | http://www.freesound.org/people/looppool/sounds/13135/ | 2 |
| `misc_cineboom` | 2013 Northern_Monkey | http://freesound.org/people/Northern_Monkey/sounds/177242/ | 3, 4, 5 |
| `perc_bell` | 2014 AlaskaRobotics | http://freesound.org/people/AlaskaRobotics/sounds/221515/ | 5 |
| `perc_snap` | 2010 SoundCollectah | http://www.freesound.org/people/SoundCollectah/sounds/109400/ | 1, 2, 3, 4, 5 |
| `perc_snap2` | 2012 Peram | http://www.freesound.org/people/Peram/sounds/158615/ | 2 |
| `sn_dub` | 2013 Adriak909 | http://freesound.org/people/Adriak909/sounds/173142/ | 3 |
| `tabla_na_s` | 2011 dio_333 | http://freesound.org/people/dio_333/sounds/130428/ | 2 |

견본 번호: 1 검격, 2 화살 명중, 3 무형검 방출, 4 전설 획득, 5 강화 대성공

```sh
curl -O https://archive.ubuntu.com/ubuntu/pool/universe/s/sonic-pi/sonic-pi-samples_3.2.2~repack-8ubuntu3_all.deb
dpkg-deb -x sonic-pi-samples_*.deb 녹음
python tools/audio/sfx.py 녹음/usr/share/sonic-pi/samples 나갈폴더
```
