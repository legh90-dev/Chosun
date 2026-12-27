/** 화면에 맞춰 크기를 정하는 규칙. 첫 화면들이 함께 쓴다 */
export interface Fit { k: number; width: number; height: number; narrow: boolean; short: boolean; tiny: boolean }

/** min, max는 배율의 한계. 이보다 작아지지 않으므로 글자가 읽히고, 넘치는 것은 밀어서 본다 */
export function fitTo(w: number, h: number, { min, max }: { min: number; max: number }): Fit {
  const narrow = w < h || w < 500;
  const k = narrow ? Math.min(max, Math.max(min, Math.min(w / 500, h / 1000))) : Math.min(max, Math.max(min, Math.min(h / 720, w / 1100)));
  return { k, width: w / k, height: h / k, narrow, short: !narrow && h / k < 600, tiny: h / k < 330 };
}

export function applyFit(stage: HTMLElement, fit: Fit): void {
  Object.assign(stage.style, { width: `${fit.width}px`, height: `${fit.height}px`, transform: `scale(${fit.k})` });
  for (const name of ['narrow', 'short', 'tiny'] as const) stage.classList.toggle(name, fit[name]);
}

/**
 * 글자판이 올라오면 안드로이드와 아이폰은 화면 크기를 그대로 둔 채 보이는 곳만 줄인다. 보이는 곳에 root를 맞추고 적던 칸이 보이게 한다.
 * 돌려준 함수를 부르면 그만둔다.
 */
export function followKeyboard(root: HTMLElement, relayout: () => void): () => void {
  const view = window.visualViewport;
  const move = () => {
    const parent = root.parentElement;
    if (!parent) return;
    const covered = view !== null && view.scale <= 1.01 && parent.clientHeight - view.height > 80;
    root.style.height = covered ? `${view.height}px` : '';
    root.style.top = covered ? `${view.offsetTop}px` : '';
    root.style.bottom = covered ? 'auto' : '';
    relayout();
    if (root.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) document.activeElement.scrollIntoView({ block: 'nearest' });
  };
  view?.addEventListener('resize', move);
  view?.addEventListener('scroll', move);
  window.addEventListener('resize', move);
  return () => {
    view?.removeEventListener('resize', move);
    view?.removeEventListener('scroll', move);
    window.removeEventListener('resize', move);
  };
}
