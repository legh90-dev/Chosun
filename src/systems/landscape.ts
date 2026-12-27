/**
 * 휴대폰을 세로로 들고 있어도 단추 한 번으로 가로 화면이 되게 한다.
 * 브라우저는 사람이 누른 뒤 전체화면이 되었을 때만 화면 방향을 바꿔 준다. 아이폰처럼 바꿀 수 없는 기기에는 돌려 달라는 안내만 남긴다.
 */
type Turnable = ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> };

export function setupLandscape(): void {
  const game = document.getElementById('game')!;
  const button = document.getElementById('rotate-start') as HTMLButtonElement;
  // 세로로도 할 수 있다. 고르면 새로 열 때까지 다시 묻지 않는다.
  document.getElementById('rotate-stay')!.addEventListener('click', () => document.getElementById('rotate')!.classList.add('stay'));
  const orientation = screen.orientation as Turnable | undefined;
  if (!document.fullscreenEnabled || typeof orientation?.lock !== 'function' || !matchMedia('(pointer: coarse)').matches) return;

  const giveUp = () => {
    button.hidden = true;
    if (document.fullscreenElement && matchMedia('(orientation: portrait)').matches) void document.exitFullscreen().catch(() => undefined);
  };
  // 게임 안의 전체화면 단추로 들어와도 가로로 고정한다. 전체화면을 나가면 브라우저가 고정을 푼다.
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) orientation.lock!('landscape').catch(giveUp);
  });
  button.addEventListener('click', () => {
    // 이미 전체화면이면 fullscreenchange가 오지 않으므로 바로 바꾼다.
    if (document.fullscreenElement) orientation.lock!('landscape').catch(giveUp);
    else game.requestFullscreen({ navigationUI: 'hide' }).catch(giveUp);
  });
  button.hidden = false;
}
