import type { Frame } from './state';

let seq = 0;
export const newId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`;

export function makeThumb(source: CanvasImageSource, w: number, h: number): string {
  const tw = 240;
  const th = Math.max(1, Math.round((h / w) * tw));
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, tw, th);
  return c.toDataURL('image/jpeg', 0.8);
}

/** 检测上下黑边（宽银幕电影常见）。一行里 90% 以上像素接近纯黑就算黑边 */
export function detectContent(bitmap: ImageBitmap): Frame['content'] {
  const w = 160;
  const h = Math.max(1, Math.round((bitmap.height / bitmap.width) * w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const isBar = (y: number) => {
    let dark = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i] + data[i + 1] + data[i + 2] < 75) dark++;
    }
    return dark / w >= 0.9;
  };
  let top = 0;
  while (top < h / 2 && isBar(top)) top++;
  let bottom = h;
  while (bottom > h / 2 && isBar(bottom - 1)) bottom--;
  // 太窄的不算黑边；整张都黑的不处理
  const t = top / h >= 0.02 ? top / h : 0;
  const b = 1 - bottom / h >= 0.02 ? bottom / h : 1;
  if (b - t < 0.3) return undefined;
  if (t === 0 && b === 1) return undefined;
  return { top: t, bottom: b };
}

export async function frameFromBitmap(bitmap: ImageBitmap, name: string): Promise<Frame> {
  return {
    content: detectContent(bitmap),
    id: newId(),
    name,
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
    thumb: makeThumb(bitmap, bitmap.width, bitmap.height),
  };
}

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

/** 解码图片文件，按文件名自然排序（截图_2 排在 截图_10 前面） */
export async function framesFromFiles(files: Iterable<File>): Promise<{ frames: Frame[]; failed: string[] }> {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  list.sort((a, b) => collator.compare(a.name, b.name));
  const frames: Frame[] = [];
  const failed: string[] = [];
  for (const file of list) {
    try {
      const bmp = await createImageBitmap(file);
      frames.push(await frameFromBitmap(bmp, file.name || '粘贴的图片'));
    } catch {
      failed.push(file.name);
    }
  }
  return { frames, failed };
}

export function filesFromDataTransfer(dt: DataTransfer | null): File[] {
  if (!dt) return [];
  const out: File[] = [];
  if (dt.items && dt.items.length) {
    for (const item of dt.items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) out.push(f);
      }
    }
  } else {
    out.push(...dt.files);
  }
  return out;
}

export function pickFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.click();
  });
}
