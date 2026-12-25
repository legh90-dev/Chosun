/**
 * 그래픽 한 장. 보통은 같은 이름으로 아틀라스에 들어 있는 그림을 쓴다.
 * url을 적으면 그 파일을 따로 불러와 우선한다. 둘 다 없으면 draw로 그린 임시 그래픽을 쓴다.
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
