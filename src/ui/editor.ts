import { detectBand } from '../detect';
import {
  bandFor,
  clampBand,
  DEFAULT_BAND,
  getState,
  MIN_BAND,
  selectedFrame,
  setState,
  subscribe,
  updateFrame,
  type Band,
  type State,
} from '../state';
import { toast } from './toast';

/** 中栏：在大图上拖动字幕区的上下边缘，或拖动整个框；在框外按住拖动可重新画一个 */
export function mountEditor(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('.stage')!;
  const wrap = root.querySelector<HTMLElement>('.canvas-wrap')!;
  const canvas = wrap.querySelector<HTMLCanvasElement>('canvas')!;
  const bandEl = wrap.querySelector<HTMLElement>('.band')!;
  const bandLabel = bandEl.querySelector<HTMLElement>('.band-label')!;
  const caption = root.querySelector<HTMLElement>('.editor-caption')!;
  const ownToggle = root.querySelector<HTMLInputElement>('#own-band')!;
  const ownLabel = ownToggle.closest('label')!;
  const detectBtn = root.querySelector<HTMLButtonElement>('#btn-detect')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('#btn-reset-band')!;

  let drawnId: string | null = null;
  let drawnBitmap: ImageBitmap | null = null;

  const currentBand = (): Band => {
    const f = selectedFrame();
    return f ? bandFor(f) : getState().band;
  };

  const commitBand = (b: Band) => {
    const s = getState();
    const f = selectedFrame(s);
    const band = clampBand(b);
    if (f?.band) updateFrame(f.id, { band });
    else setState({ band, bandTouched: true });
  };

  const fit = () => {
    const f = selectedFrame();
    if (!f) return;
    const PAD = 16;
    const sw = Math.max(1, stage.clientWidth - PAD * 2);
    const sh = Math.max(1, stage.clientHeight - PAD * 2);
    const scale = Math.min(sw / f.width, sh / f.height);
    const w = Math.max(1, Math.floor(f.width * scale));
    const h = Math.max(1, Math.floor(f.height * scale));
    wrap.style.width = `${w}px`;
    wrap.style.height = `${h}px`;
    wrap.style.left = `${Math.round((stage.clientWidth - w) / 2)}px`;
    wrap.style.top = `${Math.round((stage.clientHeight - h) / 2)}px`;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch || drawnId !== f.id || drawnBitmap !== f.bitmap) {
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(f.bitmap, 0, 0, cw, ch);
      drawnId = f.id;
      drawnBitmap = f.bitmap;
    }
  };

  const renderBand = () => {
    const f = selectedFrame();
    if (!f) return;
    const b = currentBand();
    bandEl.style.top = `${b.top * 100}%`;
    bandEl.style.height = `${(b.bottom - b.top) * 100}%`;
    const px = Math.round((b.bottom - b.top) * f.height);
    bandLabel.textContent = `字幕区 · ${px}px`;
  };

  const renderToolbar = (s: State) => {
    const f = selectedFrame(s);
    const idx = f ? s.frames.indexOf(f) : -1;
    if (!f) return;
    ownLabel.hidden = idx === 0;
    ownToggle.checked = !!f.band;
    if (idx === 0) {
      caption.textContent = '第 1 张保留完整画面。调整字幕框位置，第 2 张起只保留框内区域。';
    } else if (f.band) {
      caption.textContent = `第 ${idx + 1} 张：使用单独的字幕区。`;
    } else {
      caption.textContent = `第 ${idx + 1} 张：字幕框对所有图片统一生效。`;
    }
    root.classList.toggle('own-band', !!f.band);
  };

  // ---- 拖动交互 ----
  type Mode = 'top' | 'bottom' | 'move' | 'draw';
  let drag: { mode: Mode; startY: number; start: Band; anchor: number } | null = null;

  const yRatio = (clientY: number) => {
    const r = wrap.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientY - r.top) / r.height));
  };

  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    const y = yRatio(e.clientY);
    let mode: Mode = 'draw';
    if (t.closest('.handle.top')) mode = 'top';
    else if (t.closest('.handle.bottom')) mode = 'bottom';
    else if (t.closest('.band')) mode = 'move';
    drag = { mode, startY: y, start: currentBand(), anchor: y };
    wrap.setPointerCapture(e.pointerId);
    wrap.classList.add('dragging');
    e.preventDefault();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const y = yRatio(e.clientY);
    const { start } = drag;
    let b: Band;
    switch (drag.mode) {
      case 'top':
        b = { top: Math.min(y, start.bottom - MIN_BAND), bottom: start.bottom };
        break;
      case 'bottom':
        b = { top: start.top, bottom: Math.max(y, start.top + MIN_BAND) };
        break;
      case 'move': {
        const h = start.bottom - start.top;
        const top = Math.min(Math.max(start.top + (y - drag.startY), 0), 1 - h);
        b = { top, bottom: top + h };
        break;
      }
      case 'draw':
        if (Math.abs(y - drag.anchor) < 0.005) return;
        b = { top: Math.min(y, drag.anchor), bottom: Math.max(y, drag.anchor) };
        break;
    }
    commitBand(b);
  });

  const endDrag = () => {
    drag = null;
    wrap.classList.remove('dragging');
  };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);

  bandEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation();
    const d = (e.key === 'ArrowUp' ? -1 : 1) * (e.shiftKey ? 0.02 : 0.004);
    const b = currentBand();
    const h = b.bottom - b.top;
    const top = Math.min(Math.max(b.top + d, 0), 1 - h);
    commitBand({ top, bottom: top + h });
  });

  ownToggle.addEventListener('change', () => {
    const s = getState();
    const f = selectedFrame(s);
    if (!f) return;
    updateFrame(f.id, { band: ownToggle.checked ? { ...s.band } : undefined });
  });

  detectBtn.addEventListener('click', () => {
    const s = getState();
    const b = detectBand(s.frames);
    if (!b) return toast('没有识别到明显的字幕，请手动拖动字幕框', 'error');
    setState({ band: b, bandTouched: true });
    toast('已自动识别字幕区');
  });

  resetBtn.addEventListener('click', () => {
    const f = selectedFrame();
    if (f?.band) updateFrame(f.id, { band: undefined });
    else setState({ band: { ...DEFAULT_BAND }, bandTouched: true });
  });

  new ResizeObserver(() => {
    fit();
  }).observe(stage);

  subscribe((s, prev) => {
    if (!s.frames.length) {
      drawnId = null;
      return;
    }
    if (s.frames !== prev.frames || s.selectedId !== prev.selectedId) {
      fit();
      renderToolbar(s);
    }
    renderBand();
  });

  return {
    refresh() {
      fit();
      renderToolbar(getState());
      renderBand();
    },
  };
}
