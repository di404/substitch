import { computeLayout } from '../compose';
import { copyImage, downloadImage } from '../exporter';
import { getState, subscribe, updateSettings, type Settings } from '../state';

/** 导出面板：只放三个选择 + 两个按钮。手机上从底部弹出 */
export function mountExportSheet(dlg: HTMLDialogElement) {
  const info = dlg.querySelector<HTMLElement>('.sheet-info')!;

  const sync = () => {
    const s = getState();
    const first = s.frames[0];
    const sizeBtn = dlg.querySelector<HTMLElement>('[data-set="width"][data-val="0"]')!;
    sizeBtn.textContent = first ? `原图 ${first.width}` : '原图';
    const cur: Record<string, string> = {
      width: String([0, 1080, 720].includes(s.settings.width) ? s.settings.width : 0),
      format: s.settings.format,
      sep: s.settings.separator === 0 ? 'none' : s.settings.separatorColor === '#ffffff' ? 'white' : 'black',
    };
    dlg.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((b) => {
      const on = cur[b.dataset.set!] === b.dataset.val;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (first) {
      const l = computeLayout(s.frames, s.band, s.settings);
      info.textContent = `${s.frames.length} 张 · ${l.width} × ${l.height} 像素` + (l.downscaled ? '（已自动缩小）' : '');
    }
  };

  dlg.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t === dlg) return dlg.close(); // 点遮罩关闭
    const opt = t.closest<HTMLButtonElement>('[data-set]');
    if (opt) {
      const v = opt.dataset.val!;
      const patch: Partial<Settings> =
        opt.dataset.set === 'width'
          ? { width: Number(v) }
          : opt.dataset.set === 'format'
            ? { format: v as Settings['format'] }
            : v === 'none'
              ? { separator: 0 }
              : { separator: 2, separatorColor: v === 'white' ? '#ffffff' : '#000000' };
      updateSettings(patch);
      return;
    }
    const act = t.closest<HTMLElement>('[data-do]')?.dataset.do;
    if (act === 'save') {
      dlg.close();
      await downloadImage();
    } else if (act === 'copy') {
      dlg.close();
      await copyImage();
    } else if (act === 'close') dlg.close();
  });

  subscribe((s, p) => {
    if (dlg.open && (s.settings !== p.settings || s.frames !== p.frames)) sync();
  });

  return {
    open() {
      if (!getState().frames.length) return;
      sync();
      dlg.showModal();
    },
  };
}
