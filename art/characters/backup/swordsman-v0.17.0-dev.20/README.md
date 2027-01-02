# 검객 그래픽 백업 (v0.17.0-dev.20)

2027-01-02에 선택 화면의 그림을 또렷하게 바꾸기 전의 것이다. 디자인은 같다. 게임은 이 폴더를 읽지 않는다.

- `select.webp`, `uiPortraitSword.webp`, `uiFigureSword.webp`, `og.png`: 선택 화면 전신, 초상, 정보 창 전신, 공유 그림
- 움직임 시트와 만드는 코드 전체는 커밋 `812e6ec`에 있다.

되돌리기:

```
git checkout 812e6ec -- art/characters art/ui public/assets public/og.png src/assets tools/art tests/unit/swordsmanPose.test.mjs tests/e2e/swordsman-motion.mjs
```
