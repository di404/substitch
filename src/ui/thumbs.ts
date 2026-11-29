import { getState, moveFrame, removeFrame, setState, subscribe, type State } from '../state';

/** 左栏：图片列表。第一张为“完整画面”，可拖动排序 */
export function mountThumbs(list: HTMLElement, countEl: HTMLElement) {
  let dragId: string | null = null;

  const render = (s: State) => {
    countEl.textContent = s.frames.length ? `${s.frames.length} 张` : '';
    const selected = s.selectedId ?? s.frames[0]?.id;
    list.replaceChildren(
      ...s.frames.map((f, i) => {
        const li = document.createElement('li');
        li.className = 'thumb' + (f.id === selected ? ' selected' : '');
        li.draggable = true;
        li.dataset.id = f.id;
        li.tabIndex = 0;
        li.title = f.name;
        li.innerHTML = `
          <div class="thumb-img"><img alt="" draggable="false"></div>
          <div class="thumb-meta">
            <span class="thumb-idx">${i + 1}</span>
            <span class="thumb-tag ${i === 0 ? 'full' : ''}">${i === 0 ? '完整画面' : f.band ? '字幕·单独' : '字幕'}</span>
          </div>
          <div class="thumb-actions">
            ${i === 0 ? '' : '<button class="icon-btn" data-act="full" title="设为完整画面（移到第一张）">⤒</button>'}
            <button class="icon-btn" data-act="del" title="删除（Delete）">✕</button>
          </div>`;
        li.querySelector('img')!.src = f.thumb;
        return li;
      }),
    );
  };

  list.addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('.thumb');
    if (!li) return;
    const id = li.dataset.id!;
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'del') removeFrame(id);
    else if (act === 'full') {
      moveFrame(id, 0);
      setState({ selectedId: id });
    } else setState({ selectedId: id });
  });

  list.addEventListener('dragstart', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('.thumb');
    if (!li) return;
    dragId = li.dataset.id!;
    li.classList.add('dragging');
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('text/x-frame', dragId);
  });
  list.addEventListener('dragend', () => {
    dragId = null;
    list.querySelectorAll('.dragging,.drop-before,.drop-after').forEach((el) =>
      el.classList.remove('dragging', 'drop-before', 'drop-after'),
    );
  });
  const targetIndex = (e: DragEvent) => {
    const items = [...list.querySelectorAll<HTMLElement>('.thumb')];
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) return { i, el: items[i], before: true };
    }
    return { i: items.length, el: items[items.length - 1], before: false };
  };
  list.addEventListener('dragover', (e) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    list.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
    const t = targetIndex(e);
    t.el?.classList.add(t.before ? 'drop-before' : 'drop-after');
  });
  list.addEventListener('drop', (e) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    const { i } = targetIndex(e);
    const from = getState().frames.findIndex((f) => f.id === dragId);
    moveFrame(dragId, from < i ? i - 1 : i);
  });

  render(getState());
  subscribe((s, prev) => {
    if (s.frames !== prev.frames || s.selectedId !== prev.selectedId) {
      render(s);
      list.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    }
  });
}
