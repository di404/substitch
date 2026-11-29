/** 字幕区：上下边界，均为占图片高度的比例（0–1） */
export interface Band {
  top: number;
  bottom: number;
}

export interface Frame {
  id: string;
  name: string;
  bitmap: ImageBitmap;
  width: number;
  height: number;
  thumb: string;
  /** 单张覆盖的字幕区；未设置时使用全局字幕区 */
  band?: Band;
  /** 是否为主图（保留画面）；第一张永远是主图 */
  cover?: boolean;
  /** 去掉上下黑边后的画面范围（比例） */
  content?: Band;
}

export type OutputFormat = 'png' | 'jpeg';

export interface Settings {
  /** 输出宽度，0 表示跟随第一张图 */
  width: number;
  separator: number;
  separatorColor: string;
  format: OutputFormat;
  quality: number;
}

export interface State {
  frames: Frame[];
  band: Band;
  settings: Settings;
  selectedId: string | null;
  /** 用户是否手动调整过全局字幕区（调整过就不再自动识别覆盖） */
  bandTouched: boolean;
}

export const DEFAULT_BAND: Band = { top: 0.83, bottom: 0.97 };
export const MIN_BAND = 0.02;

const DEFAULT_SETTINGS: Settings = {
  width: 0,
  separator: 0,
  separatorColor: '#000000',
  format: 'png',
  quality: 0.92,
};

const STORAGE_KEY = 'subtitle-shot:prefs:v1';

function loadPrefs(): { band?: Band; settings?: Partial<Settings> } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePrefs(s: State) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ band: s.band, settings: s.settings }));
  } catch {
    /* 隐私模式等情况下忽略 */
  }
}

export function clampBand(b: Band): Band {
  let top = Math.min(Math.max(b.top, 0), 1 - MIN_BAND);
  let bottom = Math.min(Math.max(b.bottom, top + MIN_BAND), 1);
  return { top, bottom };
}

const prefs = loadPrefs();
let state: State = {
  frames: [],
  band: prefs.band ? clampBand(prefs.band) : { ...DEFAULT_BAND },
  settings: { ...DEFAULT_SETTINGS, ...prefs.settings },
  selectedId: null,
  bandTouched: !!prefs.band,
};

type Listener = (s: State, prev: State) => void;
const listeners = new Set<Listener>();

export function getState(): State {
  return state;
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const prev = state;
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  if (p.band || p.settings) savePrefs(state);
  listeners.forEach((l) => l(state, prev));
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function selectedFrame(s: State = state): Frame | undefined {
  return s.frames.find((f) => f.id === s.selectedId);
}

/** 第一张实际显示的范围：从画面顶部（去掉顶部黑边）到字幕区底边为止 */
export function fullView(frame: Frame, band: Band): Band {
  const c = frame.content ?? { top: 0, bottom: 1 };
  return { top: Math.min(c.top, band.top), bottom: band.bottom };
}

export function isCover(frames: Frame[], i: number): boolean {
  return i === 0 || !!frames[i]?.cover;
}

export function bandFor(frame: Frame, s: State = state): Band {
  return frame.band ?? s.band;
}

// ---- 常用操作 ----

export function addFrames(frames: Frame[]) {
  setState((s) => ({
    frames: [...s.frames, ...frames],
    selectedId: s.selectedId,
  }));
}

/** 删除一张；返回被删的帧和位置，用于“撤销” */
export function removeFrame(id: string): { frame: Frame; index: number } | null {
  const index = state.frames.findIndex((f) => f.id === id);
  if (index < 0) return null;
  const frame = state.frames[index];
  setState((s) => {
    const frames = s.frames.filter((f) => f.id !== id);
    let selectedId = s.selectedId;
    if (selectedId === id) selectedId = null;
    return { frames, selectedId };
  });
  return { frame, index };
}

export function insertFrame(frame: Frame, index: number) {
  setState((s) => {
    const frames = [...s.frames];
    frames.splice(Math.min(index, frames.length), 0, frame);
    return { frames, selectedId: frame.id };
  });
}

export function moveFrame(id: string, toIndex: number) {
  setState((s) => {
    const frames = [...s.frames];
    const from = frames.findIndex((f) => f.id === id);
    if (from < 0) return {};
    const [f] = frames.splice(from, 1);
    frames.splice(Math.max(0, Math.min(toIndex, frames.length)), 0, f);
    return { frames };
  });
}

export function clearFrames() {
  state.frames.forEach((f) => f.bitmap.close());
  setState({ frames: [], selectedId: null });
}

export function updateFrame(id: string, patch: Partial<Frame>) {
  setState((s) => ({ frames: s.frames.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ settings: { ...s.settings, ...patch } }));
}
