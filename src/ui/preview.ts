import { computeLayout, drawLayout } from '../compose';
import { getState, subscribe, updateSettings, type OutputFormat, type State } from '../state';

/** 右栏：实时预览 + 输出设置 */
export function mountPreview(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>('.preview-box')!;
  const canvas = box.querySelector<HTMLCanvasElement>('canvas')!;
  const info = root.querySelector<HTMLElement>('.preview-info')!;

  const widthSel = root.querySelector<HTMLSelectElement>('#set-width')!;
  const widthCustom = root.querySelector<HTMLInputElement>('#set-width-custom')!;
  const sepSel = root.querySelector<HTMLSelectElement>('#set-sep')!;
  const sepColor = root.querySelector<HTMLInputElement>('#set-sep-color')!;
  const fmtSel = root.querySelector<HTMLSelectElement>('#set-format')!;
  const quality = root.querySelector<HTMLInputElement>('#set-quality')!;
  const qualityRow = root.querySelector<HTMLElement>('.row-quality')!;
  const qualityVal = root.querySelector<HTMLElement>('#quality-val')!;

  let raf = 0;
  const schedule = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  };

  const draw = () => {
    const s = getState();
    if (!s.frames.length) return;
    const layout = computeLayout(s.frames, s.band, s.settings);
    const dpr = window.devicePixelRatio || 1;
    const target = Math.max(120, box.clientWidth * dpr);
    const scale = Math.min(1, target / layout.width);
    drawLayout(layout, { ...s.settings, background: '#ffffff' }, canvas, scale);
    const mp = (layout.width * layout.height) / 1e6;
    info.textContent =
      `${layout.width} × ${layout.height} px · ${s.frames.length} 张 · ${mp.toFixed(1)} MP` +
      (layout.downscaled ? ' · 已缩小以符合浏览器上限' : '');
    info.classList.toggle('warn', layout.downscaled);
  };

  const syncControls = (s: State) => {
    const { width, separator, separatorColor, format, quality: q } = s.settings;
    const preset = ['0', '1080', '720'].includes(String(width)) ? String(width) : 'custom';
    widthSel.value = preset;
    widthCustom.hidden = preset !== 'custom';
    if (preset === 'custom' && document.activeElement !== widthCustom) widthCustom.value = String(width);
    sepSel.value = String(separator);
    sepColor.value = separatorColor;
    sepColor.disabled = separator === 0;
    fmtSel.value = format;
    quality.value = String(Math.round(q * 100));
    qualityVal.textContent = `${Math.round(q * 100)}`;
    qualityRow.hidden = format !== 'jpeg';
  };

  widthSel.addEventListener('change', () => {
    if (widthSel.value === 'custom') {
      const first = getState().frames[0];
      updateSettings({ width: first ? first.width : 1280 });
      widthCustom.hidden = false;
      widthCustom.focus();
      widthCustom.select();
    } else updateSettings({ width: Number(widthSel.value) });
  });
  widthCustom.addEventListener('change', () => {
    const v = Math.round(Number(widthCustom.value));
    if (v >= 100 && v <= 8000) updateSettings({ width: v });
    else widthCustom.value = String(getState().settings.width);
  });
  sepSel.addEventListener('change', () => updateSettings({ separator: Number(sepSel.value) }));
  sepColor.addEventListener('input', () => updateSettings({ separatorColor: sepColor.value }));
  fmtSel.addEventListener('change', () => updateSettings({ format: fmtSel.value as OutputFormat }));
  quality.addEventListener('input', () => updateSettings({ quality: Number(quality.value) / 100 }));

  new ResizeObserver(schedule).observe(box);
  syncControls(getState());
  subscribe((s, prev) => {
    if (s.settings !== prev.settings) syncControls(s);
    if (s.frames !== prev.frames || s.band !== prev.band || s.settings !== prev.settings) schedule();
  });
  return { refresh: schedule };
}
