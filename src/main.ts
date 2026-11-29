import './style.css';
import { detectBand } from './detect';
import { filesFromDataTransfer, framesFromFiles, pickFiles } from './importer';
import { sampleFrames } from './sample';
import { addFrames, getState, moveFrame, setState, subscribe, type Frame } from './state';
import { mountBoard } from './ui/board';
import { mountExportSheet } from './ui/exportSheet';
import { toast } from './ui/toast';
import { openVideoDialog } from './video';
import { downloadImage } from './exporter';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const board = mountBoard($('.items'));
const sheet = mountExportSheet($<HTMLDialogElement>('#export-sheet'));

/** 新增图片后：若用户还没手动调整过字幕区，则自动识别一次 */
function accept(frames: Frame[]) {
  if (!frames.length) return;
  const wasEmpty = !getState().frames.length;
  addFrames(frames);
  const s = getState();
  if (!s.bandTouched) {
    const b = detectBand(s.frames);
    if (b) setState({ band: b });
  }
  if (!wasEmpty) {
    toast(`已添加 ${frames.length} 张`);
    requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }));
  }
}

async function importFiles(files: File[]) {
  const videos = files.filter((f) => f.type.startsWith('video/'));
  const images = files.filter((f) => f.type.startsWith('image/'));
  if (!videos.length && !images.length) {
    if (files.length) toast('只支持图片（或视频）', 'error');
    return;
  }
  if (images.length) {
    const { frames, failed } = await framesFromFiles(images);
    accept(frames);
    if (failed.length) toast(`有 ${failed.length} 张图片无法读取`, 'error');
  }
  if (videos.length) openVideoDialog(videos[0]);
}

const add = async () => importFiles(await pickFiles('image/*,video/*', true));

document.addEventListener('click', async (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
  if (act === 'add') add();
  else if (act === 'sample') {
    setState({ bandTouched: false });
    accept(await sampleFrames());
  }
});
$('#btn-add').addEventListener('click', add);
$('#btn-export').addEventListener('click', () => sheet.open());
$('#btn-clear').addEventListener('click', () => {
  const s = getState();
  if (!s.frames.length) return;
  const saved = s.frames;
  setState({ frames: [], selectedId: null });
  toast('已清空', 'info', 5000, {
    label: '撤销',
    run: () => setState({ frames: saved }),
  });
  // 5 秒后若没有撤销，释放内存
  setTimeout(() => {
    if (!getState().frames.some((f) => saved.includes(f))) saved.forEach((f) => f.bitmap.close());
  }, 5500);
});

// ---- 拖放：整个窗口都可以放 ----
let depth = 0;
const isFileDrag = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!isFileDrag(e)) return;
  depth++;
  document.body.classList.add('drop-active');
});
window.addEventListener('dragleave', (e) => {
  if (!isFileDrag(e)) return;
  depth = Math.max(0, depth - 1);
  if (!depth) document.body.classList.remove('drop-active');
});
window.addEventListener('dragover', (e) => {
  if (isFileDrag(e)) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault();
  depth = 0;
  document.body.classList.remove('drop-active');
  importFiles(filesFromDataTransfer(e.dataTransfer));
});

// ---- 粘贴 ----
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
  const i = s.frames.findIndex((f) => f.id === s.selectedId);
  if (i < 0) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    board.deleteWithUndo(s.frames[i].id);
  } else if (e.key === 'Escape') {
    setState({ selectedId: null });
  } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (e.altKey || e.metaKey)) {
    e.preventDefault();
    moveFrame(s.frames[i].id, i + (e.key === 'ArrowUp' ? -1 : 1));
  }
});

// ---- 空状态切换 ----
const sync = () => document.body.classList.toggle('has-frames', getState().frames.length > 0);
subscribe((s, p) => {
  if (s.frames !== p.frames) {
    sync();
    board.refresh();
  }
});
sync();
