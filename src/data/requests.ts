export type RequestId = 'missing' | 'record' | 'patrol' | 'dispatch' | 'trial' | 'arrows';

/**
 * 관청과 훈련원에서 듣는 의뢰. 지금은 이야기와 할 일만 들을 수 있다.
 * 받고, 세고, 보상하는 것은 서버가 맡아야 하므로 아직 만들지 않았다. 그때 여기에 목표와 보상을 더한다.
 * 의뢰의 내용은 모두 지어낸 것이다.
 */
export interface RequestDef {
  id: RequestId;
  title: string;
  /** 의뢰인이 하는 말 */
  text: string;
  /** 해야 할 일 */
  task: string;
}
export const REQUESTS: Record<RequestId, RequestDef> = {
  missing: { id: 'missing', title: '돌아오지 않는 나무꾼', text: '성 밖 숲으로 나무하러 간 사람이 벌써 셋이나 돌아오지 않았소. 식구들이 날마다 와서 우는데 우리 손이 모자라오.', task: '작은 동물의 숲을 살피기' },
  record: { id: 'record', title: '젖은 호적 장부', text: '장마에 호적 장부가 젖어 글자가 번졌소. 종로 종이 점포에 새 종이를 부탁해 두었으니 찾아다 주면 고맙겠소.', task: '종로 종이 상인에게서 종이를 받아 오기' },
  patrol: { id: 'patrol', title: '산채의 움직임', text: '충청도 산성에 산적이 들어 세곡 길을 막는다는 장계가 올라왔소. 무리가 얼마나 되는지 알아야 군사를 움직이오.', task: '산적의 산채를 정탐하기' },
  dispatch: { id: 'dispatch', title: '국경에 보낼 문서', text: '압록강의 진보로 갈 문서가 있소. 골짜기에 망령이 나온다 하여 나서는 이가 없구려.', task: '망령의 계곡을 지나 문서를 전하기' },
  trial: { id: 'trial', title: '몸풀기 시험', text: '무과를 보려거든 먼저 제 몸이 어느 만큼 버티는지 알아야 하네. 준보스 하나를 꺾고 오면 이름을 적어 두지.', task: '사냥터의 준보스를 물리치기' },
  arrows: { id: 'arrows', title: '모자라는 살대', text: '연습용 화살이 바닥났습니다. 강원도 골짜기의 곧은 나무가 살대로 으뜸이라던데요.', task: '비탈진 바위 계곡에서 살대 감을 구하기' },
};
