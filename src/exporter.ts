import { compose } from './compose';
import { getState } from './state';
import { toast } from './ui/toast';

// 在 claude.ai Artifact 中运行时，下载需要走平台的 downloads 能力；其他环境用普通 <a download>
type Downloads = { save(req: { filename: string; data: Blob }): Promise<unknown> } | null;
const claudeRt = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude;
const downloadsP: Promise<Downloads> = claudeRt?.use
  ? (claudeRt.use('downloads') as Promise<Downloads>).catch(() => null)
  : Promise.resolve(null);

function render() {
  const s = getState();
  if (!s.frames.length) return null;
  const { canvas, layout } = compose(s.frames, s.band, {
    ...s.settings,
    background: s.settings.format === 'jpeg' ? '#ffffff' : undefined,
  });
  if (layout.downscaled) toast(`图片过长，已自动缩小到 ${layout.width}px 宽以符合浏览器上限`);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('导出失败'))), type, quality),
  );
}

function timestamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export async function downloadImage() {
  const canvas = render();
  if (!canvas) return toast('请先添加图片', 'error');
  const { format, quality } = getState().settings;
  try {
    const blob = await toBlob(canvas, `image/${format}`, format === 'jpeg' ? quality : undefined);
    const filename = `taici-${timestamp()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
    const downloads = claudeRt ? await downloadsP : null;
    if (downloads) {
      try {
        await downloads.save({ filename, data: blob });
      } catch (err) {
        if ((err as { code?: string }).code === 'declined') return;
        throw new Error('当前环境无法保存文件，请改用“复制”');
      }
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    toast(`已导出 ${canvas.width} × ${canvas.height}，${(blob.size / 1024 / 1024).toFixed(2)} MB`);
  } catch (e) {
    toast(String((e as Error).message || e), 'error');
  }
}

export async function copyImage() {
  const canvas = render();
  if (!canvas) return toast('请先添加图片', 'error');
  try {
    if (!('ClipboardItem' in window) || !navigator.clipboard?.write) throw new Error('unsupported');
    // 传 Promise 可以兼容 Safari 对“用户手势”的要求
    const item = new ClipboardItem({ 'image/png': toBlob(canvas, 'image/png') });
    await navigator.clipboard.write([item]);
    toast('已复制到剪贴板，可直接粘贴到聊天窗口');
  } catch {
    toast('当前浏览器不允许复制图片，请使用“导出”下载', 'error', 3500);
  }
}
