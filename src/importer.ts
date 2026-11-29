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

export async function frameFromBitmap(bitmap: ImageBitmap, name: string): Promise<Frame> {
  return {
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
