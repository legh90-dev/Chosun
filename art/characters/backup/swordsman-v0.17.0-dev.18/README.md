# 검객 그래픽 백업 (v0.17.0-dev.18)

2027-01-01에 갓과 도포로 바꾸기 전의 검객(갑옷)이다. 게임은 이 폴더를 읽지 않는다.

- `puppet.webp`, `puppet.json`: 원화에서 나눈 조각과 관절의 자리
- `select.webp`, `uiPortraitSword.webp`, `uiFigureSword.webp`, `og.png`: 선택 화면 전신, 초상, 정보 창 전신, 공유 그림
- 움직임 시트와 만드는 코드 전체는 커밋 `9a3fdb3`에 있다.

되돌리기:

```
git checkout 9a3fdb3 -- art/characters art/ui public/assets public/og.png src/assets src/ui/classic/art.ts tools/art tests/unit
```

그 뒤에 다른 그림을 바꿨다면 검객 파일만 골라 되돌린다.
