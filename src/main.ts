import './style.css';
import { detectBand } from './detect';
import { copyImage, downloadImage } from './exporter';
import { filesFromDataTransfer, framesFromFiles, pickFiles } from './importer';
import { sampleFrames } from './sample';
import { addFrames, clearFrames, getState, removeFrame, selectedFrame, setState, subscribe, type Frame } from './state';
import { mountEditor } from './ui/editor';
import { mountPreview } from './ui/preview';
import { mountThumbs } from './ui/thumbs';
import { toast } from './ui/toast';
import { openVideoDialog } from './video';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

mountThumbs($('#thumbs'), $('#frame-count'));
const editor = mountEditor($('#editor'));
const preview = mountPreview($('.pane-preview'));

/** 新增图片后：若用户还没手动调整过字幕区，则自动识别一次 */
function accept(frames: Frame[]) {
  if (!frames.length) return;
  addFrames(frames);
  const s = getState();
  if (!s.bandTouched) {
    const b = detectBand(s.frames);
    if (b) setState({ band: b });
  }
}

async function importFiles(files: File[]) {
  const videos = files.filter((f) => f.type.startsWith('video/'));
  const images = files.filter((f) => f.type.startsWith('image/'));
  if (!videos.length && !images.length) {
    if (files.length) toast('只支持图片或视频文件', 'error');
    return;
  }
  if (images.length) {
    const { frames, failed } = await framesFromFiles(images);
    accept(frames);
    if (failed.length) toast(`有 ${failed.length} 张图片无法读取`, 'error');
    else if (frames.length > 1 || getState().frames.length > frames.length) toast(`已添加 ${frames.length} 张`);
  }
  if (videos.length) openVideoDialog(videos[0]);
}

const addImages = async () => importFiles(await pickFiles('image/*', true));
const addVideo = async () => importFiles(await pickFiles('video/*', false));
const loadSample = async () => {
  setState({ bandTouched: false });
  accept(await sampleFrames());
};

$('#btn-add').addEventListener('click', addImages);
$('#btn-video').addEventListener('click', addVideo);
$('#btn-export').addEventListener('click', downloadImage);
$('#btn-copy').addEventListener('click', copyImage);
$('#btn-clear').addEventListener('click', () => {
  if (getState().frames.length) clearFrames();
});
$('#empty').addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
  if (act === 'add') addImages();
  else if (act === 'video') addVideo();
  else if (act === 'sample') loadSample();
});

// ---- 拖放（整个窗口都是放置区）----
let dragDepth = 0;
const isFileDrag = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!isFileDrag(e)) return;
  dragDepth++;
  document.body.classList.add('drop-active');
});
window.addEventListener('dragleave', (e) => {
  if (!isFileDrag(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) document.body.classList.remove('drop-active');
});
window.addEventListener('dragover', (e) => {
  if (isFileDrag(e)) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('drop-active');
  importFiles(filesFromDataTransfer(e.dataTransfer));
});

// ---- 粘贴截图 ----
window.addEventListener('paste', (e) => {
  const files = filesFromDataTransfer(e.clipboardData);
  if (files.length) {
    e.preventDefault();
    importFiles(files);
  }
});

// ---- 快捷键 ----
window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('input,select,textarea,dialog')) return;
  const s = getState();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (s.frames.length) downloadImage();
    return;
  }
  if (!s.frames.length) return;
  const cur = selectedFrame(s);
  const idx = cur ? s.frames.indexOf(cur) : 0;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (cur) {
      e.preventDefault();
      removeFrame(cur.id);
    }
  } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !t.closest('.band')) {
    e.preventDefault();
    const next = s.frames[Math.min(Math.max(idx + (e.key === 'ArrowDown' ? 1 : -1), 0), s.frames.length - 1)];
    setState({ selectedId: next.id });
  }
});

// ---- 空状态 / 有内容 切换 ----
const syncEmpty = () => {
  const has = getState().frames.length > 0;
  const was = document.body.classList.contains('has-frames');
  document.body.classList.toggle('has-frames', has);
  if (has && !was) {
    requestAnimationFrame(() => {
      editor.refresh();
      preview.refresh();
    });
  }
};
subscribe(syncEmpty);
syncEmpty();
