import { clampBand, type Band, type Frame } from './state';

const SAMPLE_W = 320;
const BINS = 200;
const SEARCH_FROM = 0.45; // 只在画面下半部分寻找

/**
 * 自动识别字幕区。
 * 字幕通常是带描边/阴影的浅色文字：亮度高，且与左右相邻像素反差很大。
 * 逐行统计这类像素的密度，多张图取平均（字幕位置固定、画面内容变化），找出得分最高的连续行段。
 */
export function detectBand(frames: Frame[]): Band | null {
  if (!frames.length) return null;
  const picks = sample(frames, 8);
  const acc = new Float32Array(BINS);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  for (const f of picks) {
    const w = SAMPLE_W;
    const h = Math.max(1, Math.round((f.height / f.width) * w));
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(f.bitmap, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    }
    const rowScore = new Float32Array(h);
    for (let y = Math.floor(h * SEARCH_FROM); y < h; y++) {
      let n = 0;
      for (let x = 2; x < w - 2; x++) {
        const v = lum[y * w + x];
        if (v < 175) continue;
        const l = lum[y * w + x - 2];
        const r = lum[y * w + x + 2];
        if (v - l > 70 || v - r > 70) n++;
      }
      rowScore[y] = n / w;
    }
    // 重采样到统一的 BINS 个区间，便于不同尺寸的图相加
    for (let b = 0; b < BINS; b++) {
      const y0 = Math.floor((b / BINS) * h);
      const y1 = Math.max(y0 + 1, Math.floor(((b + 1) / BINS) * h));
      let s = 0;
      for (let y = y0; y < y1; y++) s += rowScore[y];
      acc[b] += s / (y1 - y0) / picks.length;
    }
  }

  // 平滑
  const sm = new Float32Array(BINS);
  for (let b = 0; b < BINS; b++) {
    let s = 0;
    let c = 0;
    for (let k = -2; k <= 2; k++) {
      const j = b + k;
      if (j >= 0 && j < BINS) {
        s += acc[j];
        c++;
      }
    }
    sm[b] = s / c;
  }

  let peak = -1;
  let peakVal = 0;
  for (let b = Math.floor(BINS * SEARCH_FROM); b < BINS; b++) {
    if (sm[b] > peakVal) {
      peakVal = sm[b];
      peak = b;
    }
  }
  if (peak < 0 || peakVal < 0.012) return null;

  const thr = peakVal * 0.3;
  const GAP = 5; // 允许双行字幕之间的空隙
  const extend = (from: number, dir: 1 | -1) => {
    let edge = from;
    let b = from;
    while (true) {
      let found = -1;
      for (let k = 1; k <= GAP; k++) {
        const j = b + dir * k;
        if (j < 0 || j >= BINS) break;
        if (sm[j] >= thr) {
          found = j;
          break;
        }
      }
      if (found < 0) break;
      b = found;
      edge = found;
    }
    return edge;
  };
  const start = extend(peak, -1);
  const end = extend(peak, 1);
  const top = start / BINS;
  const bottom = (end + 1) / BINS;
  const pad = Math.max(0.012, (bottom - top) * 0.3);
  const band = clampBand({ top: top - pad, bottom: bottom + pad });
  // 过高的区域不像字幕，放弃
  if (band.bottom - band.top > 0.35) return null;
  return band;
}

function sample<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr;
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(arr[Math.round((i * (arr.length - 1)) / (n - 1))]);
  return out;
}
