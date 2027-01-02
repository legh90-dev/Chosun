# 검객 그래픽 백업 (v0.17.0-dev.19)

2027-01-02에 갓과 갑옷으로 바꾸기 전의 검객(갓과 남색 도포)이다. 게임은 이 폴더를 읽지 않는다.

- `puppet.webp`, `puppet.json`: 원화에서 나눈 조각과 관절의 자리
- `select.webp`, `uiPortraitSword.webp`, `uiFigureSword.webp`, `og.png`: 선택 화면 전신, 초상, 정보 창 전신, 공유 그림
- 원화는 `art/characters/references/muse/swordsman-dopo`에 그대로 있다.
- 움직임 시트와 만드는 코드 전체는 커밋 `146bf3f`에 있다.

되돌리기:

```
git checkout 146bf3f -- art/characters art/ui public/assets public/og.png src/assets src/ui/classic/art.ts tools/art tests/unit
```

`tests/unit/swords.test.mjs`는 새로 생긴 시험이라 함께 지운다. 그 뒤에 다른 그림을 바꿨다면 검객 파일만 골라 되돌린다.
