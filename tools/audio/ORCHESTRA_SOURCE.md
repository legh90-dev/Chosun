# 관현악 녹음의 출처와 이용 조건

`orchestra.py`가 쓰는 관현악 녹음(팀파니, 큰북, 다이코, 심벌, 트롬본, 금관 합주, 호른, 첼로, 현악 합주, 합창, 하프, 종, 글로켄슈필, 벨 트리, 뒤집은 심벌)이다. 원본 모음은 저장소에 넣지 않았다.

- 이름: **Fluid (R3) General MIDI SoundFont**, 만든 사람 Frank Wen
- 받은 곳: `https://archive.ubuntu.com/ubuntu/pool/universe/f/fluid-soundfont/fluid-soundfont-gm_3.1-5.3_all.deb`
- 꾸러미의 SHA-256: `eadee8a07697a15789c16c542b355cdf5bc01f97f7c19d1ac8ae237c7d73fce4`
- 이용 조건: **MIT**. 꾸러미 안의 `usr/share/doc/fluid-soundfont-gm/copyright`에서 2027-01-01에 직접 읽었다. 만든 사람은 "일부는 공유 재산(public domain)인 녹음을 다듬은 것이고, 대부분은 나와 함께한 사람들이 녹음한 것"이라고 적었다.
- 쓸 수 있는 범위: 상업적 이용, 고침, 재배포. 저작권 표시와 아래의 글을 함께 두어야 한다. 게임과 함께 나가는 사본은 `public/licenses.txt`다.
- 쓰는 소리: `common-levelup`(레벨업). `proposals.py`의 견본(`audio/proposals/`)은 아직 게임에 없다.
- **리니지M을 비롯한 다른 게임의 소리는 쓰지도, 베끼지도 않았다.** 참고한 것은 "웅장하고 묵직한 모바일 MMORPG"라는 방향뿐이다.

```sh
curl -O https://archive.ubuntu.com/ubuntu/pool/universe/f/fluid-soundfont/fluid-soundfont-gm_3.1-5.3_all.deb
dpkg-deb -x fluid-soundfont-gm_*.deb 관현악
python tools/audio/sfx_all.py CC0녹음폴더 관현악/usr/share/sounds/sf2/FluidR3_GM.sf2 나갈폴더 common/levelup
```

PROJECT CHOSUN RPG - third-party notices

The level-up sound contains processed samples from "Fluid (R3) General MIDI SoundFont".

Copyright (c) 2000-2002, 2008 Frank Wen
Copyright (c) 2008 Toby Smithe

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.
