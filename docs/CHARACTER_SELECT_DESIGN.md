# 캐릭터 선택 화면 개선 설계

v0.15.3에서 만든 화면의 뼈대(왼쪽 다섯 자리, 가운데 인물, 오른쪽 정보, 아래 단추)는 그대로 두고 그림과 정보를 공식 디자인에 맞춘다. 확인을 받은 뒤 적용한다. 지금 들어 있는 코드로 그린 일러스트는 임시다.

## 바꿀 것

| 순서 | 내용 | 바뀌는 곳 | 위험 |
|---|---|---|---|
| 1 | 레퍼런스에서 바탕과 별 표시를 뺀 전신 그림을 쓴다. 얼굴과 옷은 고치지 않는다. 검객의 칼만 환도로 다시 그렸다. 그림은 `art/characters/select`에 준비했고 아직 화면에 잇지 않았다 | `src/assets/front/<직업>.webp`, `art.ts`의 얼굴 위치 | 낮음 |
| 2 | 직업마다 배경의 분위기를 나눈다. 검객은 달밤의 연무장, 궁수는 해 질 녘 숲가의 활터 | `<직업>Yard.webp` | 낮음 |
| 3 | 직업 색을 맞춘다. 검객 남색, 궁수 초록. 지금은 검객이 붉은색, 궁수가 파란색이다 | `classes.ts`의 `color` | 다른 화면의 색도 바뀐다 |
| 4 | 새 캐릭터를 만들 때 직업의 특징을 세 줄로 비교한다: 사거리, 한 번의 피해, 버티는 힘. 실제 수치에서 뽑는다 | `CharacterSelect.ts` | 낮음 |
| 5 | 다섯 자리의 작은 얼굴도 새 그림에서 자른다 | 1과 함께 | 낮음 |

능력치의 값, 만들기, 지우기, 이름 바꾸기, 게임 시작의 동작은 바꾸지 않는다.

## 배치

```
PC, 태블릿 가로
┌──────────┬───────────────────────┬───────────┐
│ 자리 1~5 │   인물 전신(배경 위)   │ 이름, 직업 │
│ 얼굴·이름 │   화면 높이의 80~88%   │ 레벨, 능력 │
│ 레벨·직업 │   무기 끝까지 보인다   │ 장비, 위치 │
├──────────┴───────────────────────┴───────────┤
│ 삭제         캐릭터 생성            게임 시작 │
└───────────────────────────────────────────────┘
휴대폰 가로: 자리는 얼굴과 레벨만, 정보는 이름과 능력치만. 인물은 무릎 위까지 보여도 된다.
세로 화면: 위에 인물, 가운데 정보, 아래에 자리와 단추.
```

- 활은 폭이 넓다. 궁수 그림의 가로는 높이의 약 60%이므로 휴대폰에서는 활 끝이 정보 판 뒤로 들어간다. 얼굴과 손이 가리지 않으면 허용한다.
- 인물 뒤 배경은 인물보다 채도와 대비를 낮춘다. 검객은 어두워서 어깨와 머리 뒤에 옅은 달빛을 둔다.
- 단추의 누르는 영역은 휴대폰에서 44px 이상으로 한다.

## 그림 규격

| 파일 | 규격 | 비고 |
|---|---|---|
| `swordsman.webp`, `archer.webp` | 1000×1300, 투명, 발바닥이 아래에서 50px 위 | 원본 인물의 높이가 약 1060px이라 1.12~1.15배로 늘려야 꽉 찬다. 큰 PC에서 조금 부드럽게 보인다 |
| 권장 원본 | 세로 2000px 이상, 투명 배경 | 같은 도구에서 크게 다시 받을 수 있으면 가장 좋다 |
| `<직업>Yard.webp` | 1600×900 | 배경만. 사람과 글자가 없어야 한다 |

배경 프롬프트(필요할 때):

> Empty Joseon-era palace training yard at night, tiled roofs, full moon, thin mist, stone floor in the lower third, deep navy and ink tones with small warm lantern light, semi-realistic painted Korean MMORPG background, low contrast center for a character, no people, no text, 16:9.

> Empty archery ground at the edge of a pine forest at dusk, Joseon-era wooden pavilion in the distance, earth floor in the lower third, dark green and brown tones, semi-realistic painted Korean MMORPG background, low contrast center for a character, no people, no text, 16:9.

## 확인할 것

일곱 가지 화면 크기에서 얼굴이 가리지 않는지, 두 직업을 번갈아 골랐을 때 발의 위치가 같은지, 그림을 다 받기 전에 빈 화면이 보이지 않는지. `npm run test:front`에 더한다.
