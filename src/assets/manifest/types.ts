/**
 * 그래픽 한 장. url의 파일을 불러오고, 없거나 실패하면 draw로 그린 임시 그래픽을 쓴다.
 * 이미지를 바꾸려면 public/assets/의 파일을 교체하거나 url을 고친다.
 */
export interface SheetAsset {
  url?: string;
  draw: (c: CanvasRenderingContext2D) => void;
}

export interface ImageAsset extends SheetAsset {
  /** 게임 안에서의 크기. 이미지 파일은 이보다 커도 되며 표시할 때 맞춘다 */
  width: number;
  height: number;
  /** 지면에 닿는 기준점(0~1) */
  originX?: number;
  originY?: number;
}
