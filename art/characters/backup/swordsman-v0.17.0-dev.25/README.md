# 검객 그래픽 백업 (v0.17.0-dev.25)

2027-01-02에 한 칸씩 그린 Muse 그림으로 바꾸기 전의 검객이다. 게임은 이 폴더를 읽지 않는다.

- 움직임 시트와 만드는 코드 전체는 커밋 `5efb1c8`에 있다. 조각(`art/characters/puppet`)과 관절 코드(`tools/art/puppet`)는 지금 저장소에도 그대로 있다.
- 선택 화면, 초상, 정보 창, 공유 그림은 이번에 바꾸지 않았다.

되돌리기:

```
git checkout 5efb1c8 -- art/characters public/assets src/assets/atlas.json src/characters/ActorView.ts src/characters/PlayerView.ts tools/art tests/unit/heroArt.test.mjs
git rm -r art/characters/muse tools/art/muse tools/art/muse.js src/assets/swordsmanShift.json
```

그 뒤에 다른 그림을 바꿨다면 검객 파일만 골라 되돌린다.
