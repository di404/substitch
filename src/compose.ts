import { fullView, isCover, type Band, type Frame } from './state';

export interface ComposeOptions {
  /** 目标输出宽度（像素），0 表示跟随第一张 */
  width: number;
  separator: number;
  separatorColor: string;
  /** 背景色（JPG 时用于填充） */
  background?: string;
}

export interface Segment {
  frame: Frame;
  sy: number;
  sh: number;
  dy: number;
  dh: number;
}

export interface Layout {
  width: number;
  height: number;
  separator: number;
  segments: Segment[];
  /** 是否因为超过浏览器画布上限而被自动缩小 */
  downscaled: boolean;
}

// 兼容 Safari 的保守上限
const MAX_SIDE = 16384;
const MAX_PIXELS = 16_777_216;

function buildLayout(frames: Frame[], band: Band, width: number, separator: number): Layout {
  const segments: Segment[] = [];
  let y = 0;
  frames.forEach((frame, i) => {
    const scale = width / frame.width;
    const v = fullView(frame, frame.band ?? band);
    let sy = Math.round(v.top * frame.height);
    let sh = Math.max(1, Math.round((v.bottom - v.top) * frame.height));
    if (!isCover(frames, i)) {
      const b = frame.band ?? band;
      sy = Math.round(b.top * frame.height);
      sh = Math.max(1, Math.round((b.bottom - b.top) * frame.height));
    }
    const dh = Math.max(1, Math.round(sh * scale));
    if (i > 0) y += separator;
    segments.push({ frame, sy, sh, dy: y, dh });
    y += dh;
  });
  return { width, height: y, separator, segments, downscaled: false };
}

/** 计算拼接布局（不绘制），供预览信息和导出共用 */
export function computeLayout(frames: Frame[], band: Band, opts: ComposeOptions): Layout {
  if (!frames.length) return { width: 0, height: 0, separator: 0, segments: [], downscaled: false };
  const baseWidth = Math.round(opts.width > 0 ? opts.width : frames[0].width);
  let layout = buildLayout(frames, band, baseWidth, opts.separator);
  const factor = Math.min(
    1,
    MAX_SIDE / layout.width,
    MAX_SIDE / layout.height,
    Math.sqrt(MAX_PIXELS / (layout.width * layout.height)),
  );
  if (factor < 1) {
    const w = Math.max(1, Math.floor(baseWidth * factor * 0.995));
    layout = buildLayout(frames, band, w, Math.round(opts.separator * factor));
    layout.downscaled = true;
  }
  return layout;
}

/** 按布局把各帧绘制到画布上；preview 时可传入更小的 scale */
export function drawLayout(layout: Layout, opts: ComposeOptions, canvas: HTMLCanvasElement, scale = 1) {
  const W = Math.max(1, Math.round(layout.width * scale));
  const H = Math.max(1, Math.round(layout.height * scale));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.clearRect(0, 0, W, H);
  }
  layout.segments.forEach((seg, i) => {
    const dy = Math.round(seg.dy * scale);
    const nextDy = i + 1 < layout.segments.length ? Math.round(layout.segments[i + 1].dy * scale) : H;
    const dh = Math.max(1, Math.round((seg.dy + seg.dh) * scale) - dy);
    ctx.drawImage(seg.frame.bitmap, 0, seg.sy, seg.frame.width, seg.sh, 0, dy, W, dh);
    if (i + 1 < layout.segments.length && layout.separator > 0) {
      ctx.fillStyle = opts.separatorColor;
      ctx.fillRect(0, dy + dh, W, Math.max(1, nextDy - dy - dh));
    }
  });
}

export function compose(frames: Frame[], band: Band, opts: ComposeOptions, canvas = document.createElement('canvas')) {
  const layout = computeLayout(frames, band, opts);
  drawLayout(layout, opts, canvas);
  return { canvas, layout };
}
