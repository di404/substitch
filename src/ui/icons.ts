const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  cover: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/>'),
  reset: svg('<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>'),
  magic: svg('<path d="M5 19L17 7M15 5l4 4M8 3v2M3 8h2M19 15v2M17 16h2"/>'),
  subtitle: svg('<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 12h10"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
};
