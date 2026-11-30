import { detectBand } from '../detect';
import {
  clampBand,
  fullView,
  isCover,
  getState,
  insertFrame,
  MIN_BAND,
  moveFrame,
  removeFrame,
  setState,
  subscribe,
  updateFrame,
  type Band,
  type Frame,
  type State,
} from '../state';
import { icons } from './icons';
import { toast } from './toast';

/**
 * 主画布：直接显示拼接后的长图，所见即所得。
 * - 第一张完整显示，上面的黄色框就是字幕区：拖动它，下面所有字幕条一起变。
 * - 点选某一条字幕，拖动它的上下边缘，只调整这一张。
 */
interface Item {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  key: string;
  actionsKey: string;
}

export function mountBoard(list: HTMLElement) {
  const items = new Map<string, Item>();

  // ---------- 渲染 ----------
  const create = (f: Frame): Item => {
    const el = document.createElement('figure');
    el.className = 'item';
    el.dataset.id = f.id;
    el.innerHTML = `
      <canvas></canvas>
      <div class="shade" hidden></div>
      <div class="band" hidden><span class="band-label"></span><i class="grip top"></i><i class="grip bottom"></i></div>
      <i class="edge top" aria-hidden="true"><span></span></i>
      <i class="edge bottom" aria-hidden="true"><span></span></i>
      <div class="actions"></div>`;
    return { el, canvas: el.querySelector('canvas')!, key: '', actionsKey: '' };
  };

  const actionButtons = (s: State, f: Frame, i: number) => {
    const n = s.frames.length;
    const btn = (act: string, icon: string, label: string, extra = '') =>
      `<button data-act="${act}" title="${label}" aria-label="${label}" ${extra}>${icon}</button>`;
    const out: string[] = [];
    if (i === 0) out.push(btn('detect', icons.magic, '自动对准字幕'));
    if (i > 0 && f.band) out.push(btn('reset', icons.reset, '跟随统一字幕区'));
    if (i > 0)
      out.push(
        btn('cover', f.cover ? icons.subtitle : icons.cover, f.cover ? '改回台词' : '设为主图', f.cover ? 'class="on"' : ''),
      );
    out.push(btn('up', icons.up, '上移', i === 0 ? 'disabled' : ''));
    out.push(btn('down', icons.down, '下移', i === n - 1 ? 'disabled' : ''));
    out.push(btn('del', icons.trash, '删除'));
    return out.join('');
  };

  const render = () => {
    const s = getState();
    const W = list.clientWidth;
    if (!W) return;
    const dpr = window.devicePixelRatio || 1;
    const outW = s.settings.width > 0 ? s.settings.width : s.frames[0]?.width || W;
    const seen = new Set<string>();

    s.frames.forEach((f, i) => {
      seen.add(f.id);
      let it = items.get(f.id);
      if (!it) {
        it = create(f);
        items.set(f.id, it);
      }
      const { el, canvas } = it;
      if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null);

      const first = isCover(s.frames, i);
      const band = f.band ?? s.band;
      const view = first ? fullView(f, band) : band;
      const sy = Math.round(view.top * f.height);
      const sh = Math.max(1, Math.round((view.bottom - view.top) * f.height));
      const h = Math.max(1, Math.round((W * sh) / f.width));
      const key = `${W}|${dpr}|${sy}|${sh}|${f.width}`;
      if (key !== it.key) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.height = `${h}px`;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(f.bitmap, 0, sy, f.width, sh, 0, 0, canvas.width, canvas.height);
        it.key = key;
      }

      el.classList.toggle('first', first);
      el.classList.toggle('lead', i === 0);
      el.classList.toggle('strip', !first);
      el.classList.toggle('own', !first && !!f.band);
      el.classList.toggle('selected', s.selectedId === f.id);
      const sep = !first && s.settings.separator > 0 ? Math.max(1, Math.round((s.settings.separator * W) / outW)) : 0;
      el.style.borderTop = sep ? `${sep}px solid ${s.settings.separatorColor}` : '';

      const bandEl = el.querySelector<HTMLElement>('.band')!;
      // 只有第一张显示字幕框；其他主图跟随它（选中后可拖底边单独调整）
      const lead = i === 0;
      bandEl.hidden = !lead;
      const shade = el.querySelector<HTMLElement>('.shade')!;
      shade.hidden = !lead;
      if (lead) {
        const vh = view.bottom - view.top;
        bandEl.style.top = `${((band.top - view.top) / vh) * 100}%`;
        bandEl.style.height = `${((band.bottom - band.top) / vh) * 100}%`;
        shade.style.height = `${((band.top - view.top) / vh) * 100}%`;
        bandEl.querySelector('.band-label')!.textContent = '字幕区';
      }

      const ak = `${i}|${s.frames.length}|${!!f.band}|${!!f.cover}`;
      if (ak !== it.actionsKey) {
        el.querySelector('.actions')!.innerHTML = actionButtons(s, f, i);
        it.actionsKey = ak;
      }
    });

    document.body.classList.toggle('has-selection', !!s.selectedId && seen.has(s.selectedId));
    for (const [id, it] of items) {
      if (!seen.has(id)) {
        it.el.remove();
        items.delete(id);
      }
    }
  };

  let raf = 0;
  const schedule = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  };

  // ---------- 操作按钮 ----------
  const deleteWithUndo = (id: string) => {
    const removed = removeFrame(id);
    if (!removed) return;
    toast('已删除 1 张', 'info', 4000, { label: '撤销', run: () => insertFrame(removed.frame, removed.index) });
  };

  list.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.actions button');
    const itemEl = (e.target as HTMLElement).closest<HTMLElement>('.item');
    if (!itemEl) return;
    const id = itemEl.dataset.id!;
    if (!btn) return;
    const s = getState();
    const i = s.frames.findIndex((f) => f.id === id);
    switch (btn.dataset.act) {
      case 'del':
        deleteWithUndo(id);
        break;
      case 'up':
        moveFrame(id, i - 1);
        break;
      case 'down':
        moveFrame(id, i + 1);
        break;
      case 'cover':
        updateFrame(id, { cover: !s.frames[i].cover });
        break;
      case 'reset':
        updateFrame(id, { band: undefined });
        break;
      case 'detect': {
        const b = detectBand(s.frames);
        if (b) {
          setState({ band: b, bandTouched: true });
          toast('已自动对准字幕');
        } else toast('没找到明显的字幕，请手动拖动黄框', 'error');
        break;
      }
    }
  });

  // ---------- 拖动 ----------
  type Mode = 'top' | 'bottom' | 'move' | 'draw' | 'edge-top' | 'edge-bottom';
  let drag: {
    mode: Mode;
    id: string;
    y0: number;
    start: Band;
    anchor: number;
    fullH: number;
    rect: DOMRect;
    view: Band;
  } | null = null;

  list.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.actions')) return;
    const itemEl = t.closest<HTMLElement>('.item');
    if (!itemEl) return;
    const id = itemEl.dataset.id!;
    const s = getState();
    const f = s.frames.find((x) => x.id === id);
    if (!f) return;
    const first = isCover(s.frames, s.frames.indexOf(f));
    if (s.selectedId !== id) setState({ selectedId: id });

    let mode: Mode | null = null;
    if (first && s.frames[0].id === id) {
      if (t.closest('.grip.top')) mode = 'top';
      else if (t.closest('.grip.bottom')) mode = 'bottom';
      else if (t.closest('.band')) mode = 'move';
      else if (e.pointerType === 'mouse') mode = 'draw';
    } else {
      if (t.closest('.edge.top')) mode = 'edge-top';
      else if (t.closest('.edge.bottom')) mode = 'edge-bottom';
    }
    if (!mode || e.button !== 0) return;
    const rect = itemEl.querySelector('canvas')!.getBoundingClientRect();
    const start = f.band ?? s.band;
    const view = first ? fullView(f, start) : start;
    const vh = view.bottom - view.top;
    const anchor = view.top + ((e.clientY - rect.top) / rect.height) * vh;
    drag = { mode, id, y0: e.clientY, start, anchor, fullH: (rect.width * f.height) / f.width, rect, view };
    list.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging');
    e.preventDefault();
  });

  list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { start, mode } = drag;
    if (mode === 'edge-top' || mode === 'edge-bottom') {
      const d = (e.clientY - drag.y0) / drag.fullH;
      const b =
        mode === 'edge-top'
          ? { top: Math.min(start.top + d, start.bottom - MIN_BAND), bottom: start.bottom }
          : { top: start.top, bottom: Math.max(start.bottom + d, start.top + MIN_BAND) };
      updateFrame(drag.id, { band: clampBand(b) });
      return;
    }
    // 坐标换算成整张原图的比例（第一张可能裁掉了黑边）
    const vh = drag.view.bottom - drag.view.top;
    const y = Math.min(1, Math.max(0, drag.view.top + ((e.clientY - drag.rect.top) / drag.rect.height) * vh));
    const dy = ((e.clientY - drag.y0) / drag.rect.height) * vh;
    let b: Band;
    if (mode === 'top') b = { top: Math.min(start.top + dy, start.bottom - MIN_BAND), bottom: start.bottom };
    else if (mode === 'bottom') b = { top: start.top, bottom: Math.max(start.bottom + dy, start.top + MIN_BAND) };
    else if (mode === 'move') {
      const h = start.bottom - start.top;
      const top = Math.min(Math.max(start.top + dy, 0), 1 - h);
      b = { top, bottom: top + h };
    } else {
      if (Math.abs(y - drag.anchor) < 0.01) return;
      b = { top: Math.min(y, drag.anchor), bottom: Math.max(y, drag.anchor) };
    }
    // 主图有单独字幕区时只改它自己，否则改统一字幕区
    const own = getState().frames.find((x) => x.id === drag!.id)?.band;
    if (own) updateFrame(drag.id, { band: clampBand(b) });
    else setState({ band: clampBand(b), bandTouched: true });
  });

  const end = () => {
    drag = null;
    document.body.classList.remove('dragging');
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);

  // 点空白处取消选中
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (!t.closest('.item') && !t.closest('.toasts') && getState().selectedId) setState({ selectedId: null });
  });

  new ResizeObserver(schedule).observe(list);
  subscribe((s, p) => {
    if (s.frames !== p.frames || s.band !== p.band || s.settings !== p.settings || s.selectedId !== p.selectedId || s.bandTouched !== p.bandTouched)
      schedule();
  });
  return { refresh: schedule, deleteWithUndo };
}
