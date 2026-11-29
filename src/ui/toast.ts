let host: HTMLElement | null = null;

export interface ToastAction {
  label: string;
  run: () => void;
}

export function toast(msg: string, kind: 'info' | 'error' = 'info', ms = 2600, action?: ToastAction) {
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  host.querySelectorAll('.toast.has-action').forEach((el) => el.remove());
  const el = document.createElement('div');
  el.className = `toast ${kind}` + (action ? ' has-action' : '');
  const text = document.createElement('span');
  text.textContent = msg;
  el.appendChild(text);
  const close = () => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  };
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.addEventListener('click', () => {
      action.run();
      close();
    });
    el.appendChild(b);
  }
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(close, ms);
}
