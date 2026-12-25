import type Phaser from 'phaser';

/** 이미지를 불러와 텍스처로 등록한다. 성공했으면 true. 실패해도 예외를 던지지 않는다. */
export async function loadTexture(scene: Phaser.Scene, key: string, url: string): Promise<boolean> {
  try {
    const image = await decode(url);
    // createImageBitmap 결과도 WebGL에 그대로 올릴 수 있으나 Phaser의 타입에는 빠져 있다.
    scene.textures.addImage(key, image as HTMLImageElement);
    return true;
  } catch {
    return false;
  }
}

/** 압축을 푸는 일을 별도 스레드에 맡겨 화면이 멈추지 않게 한다. 지원하지 않으면 일반 이미지로 읽는다. */
async function decode(url: string): Promise<ImageBitmap | HTMLImageElement> {
  let blob: Blob | null = null;
  try {
    const response = await fetch(url);
    if (response.ok) blob = await response.blob();
    else throw new RangeError(`${response.status}`);
  } catch (e) {
    if (e instanceof RangeError) throw e;
  }
  if (blob && 'createImageBitmap' in window) {
    try {
      return await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
    } catch {
      // 아래의 일반 이미지로 다시 시도한다.
    }
  }
  const image = new Image();
  image.src = blob ? URL.createObjectURL(blob) : url;
  await image.decode();
  return image;
}
