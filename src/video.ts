import { frameFromBitmap } from './importer';
import { addFrames } from './state';
import { toast } from './ui/toast';

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

/** 打开视频取帧对话框：拖进度条找到台词，按 S 或点按钮截取当前帧 */
export function openVideoDialog(file: File) {
  const url = URL.createObjectURL(file);
  const dlg = document.createElement('dialog');
  dlg.className = 'video-dialog';
  dlg.innerHTML = `
    <div class="vd-head">
      <strong>从视频取帧</strong>
      <span class="vd-name"></span>
      <button class="icon-btn vd-close" aria-label="关闭">✕</button>
    </div>
    <video class="vd-video" controls playsinline preload="auto"></video>
    <div class="vd-bar">
      <div class="vd-steps">
        <button data-step="-1" title="后退 1 秒（Shift+←）">−1s</button>
        <button data-step="-0.04" title="后退约 1 帧（←）">−1帧</button>
        <span class="vd-time">00:00.00</span>
        <button data-step="0.04" title="前进约 1 帧（→）">+1帧</button>
        <button data-step="1" title="前进 1 秒（Shift+→）">+1s</button>
      </div>
      <div class="vd-actions">
        <span class="vd-count">已截取 0 帧</span>
        <button class="primary vd-grab">截取当前帧 <kbd>S</kbd></button>
        <button class="vd-done">完成</button>
      </div>
    </div>`;
  document.body.appendChild(dlg);
  const video = dlg.querySelector<HTMLVideoElement>('.vd-video')!;
  const timeEl = dlg.querySelector<HTMLElement>('.vd-time')!;
  const countEl = dlg.querySelector<HTMLElement>('.vd-count')!;
  dlg.querySelector<HTMLElement>('.vd-name')!.textContent = file.name;
  video.src = url;
  let count = 0;

  video.addEventListener('timeupdate', () => (timeEl.textContent = fmt(video.currentTime)));
  video.addEventListener('seeked', () => (timeEl.textContent = fmt(video.currentTime)));
  video.addEventListener('error', () => {
    toast('无法播放这个视频格式，请换成 MP4 或 WebM', 'error', 4000);
    close();
  });

  const step = (d: number) => {
    video.pause();
    video.currentTime = Math.min(Math.max(0, video.currentTime + d), video.duration || 0);
  };

  const grab = async () => {
    if (!video.videoWidth) return;
    try {
      const bmp = await createImageBitmap(video);
      const base = file.name.replace(/\.[^.]+$/, '');
      addFrames([await frameFromBitmap(bmp, `${base} @ ${fmt(video.currentTime)}`)]);
      count++;
      countEl.textContent = `已截取 ${count} 帧`;
      dlg.classList.remove('flash');
      void dlg.offsetWidth;
      dlg.classList.add('flash');
    } catch {
      toast('截取失败', 'error');
    }
  };

  const close = () => {
    video.pause();
    URL.revokeObjectURL(url);
    dlg.close();
    dlg.remove();
    if (count) toast(`已从视频添加 ${count} 帧`);
  };

  dlg.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) =>
    b.addEventListener('click', () => step(parseFloat(b.dataset.step!))),
  );
  dlg.querySelector('.vd-grab')!.addEventListener('click', grab);
  dlg.querySelector('.vd-done')!.addEventListener('click', close);
  dlg.querySelector('.vd-close')!.addEventListener('click', close);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      grab();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      step(dir * (e.shiftKey ? 1 : 0.04));
    } else if (e.key === ' ' && e.target !== video) {
      e.preventDefault();
      video.paused ? video.play() : video.pause();
    }
    e.stopPropagation();
  });
  dlg.showModal();
}
