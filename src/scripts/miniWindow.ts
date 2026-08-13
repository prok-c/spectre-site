// Shared drag + resize + close + maximize behavior for the desktop-style
// mini preview windows on the index page (MiniIDE, MiniJournal, MiniField).
//
// Usage: call initMiniWindow(id) once per window id, where the DOM
// contains a root element with that id, a [data-drag-handle] child,
// a [data-mini-close] button, and a [data-mini-maximize] button.
// The maximize target URL is read from the maximize button's
// data-href attribute. A [data-resize-handle] child (bottom-right
// corner grip) is optional — if present, the window becomes resizable.
//
// Closing a window dispatches a "mini-window:closed" event on
// `document` with { detail: { id } } so a dock can offer to reopen it.
// Reopening dispatches "mini-window:restore" — call restoreMiniWindow(id)
// to trigger it, or let the dock do so directly.

const MIN_WIDTH = 180;
const MIN_HEIGHT = 120;
const DOUBLE_TAP_MS = 350;

let zCounter = 100;

// ---- sound effects ----
// Preload once and clone on each play so overlapping close/restore
// clicks don't cut each other off.
let closeSound: HTMLAudioElement | null = null;
let restoreSound: HTMLAudioElement | null = null;

function getSound(kind: 'close' | 'restore'): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (kind === 'close') {
    if (!closeSound) {
      closeSound = new Audio('/sounds/whoosh-close.mp3');
      closeSound.volume = 0.18;
      closeSound.preload = 'auto';
    }
    return closeSound;
  }
  if (!restoreSound) {
    restoreSound = new Audio('/sounds/whoosh-restore.mp3');
    restoreSound.volume = 0.16;
    restoreSound.preload = 'auto';
  }
  return restoreSound;
}

function playSound(kind: 'close' | 'restore') {
  const base = getSound(kind);
  if (!base) return;
  const node = base.cloneNode(true) as HTMLAudioElement;
  node.volume = base.volume;
  // browsers may block autoplay before any user gesture; both calls here
  // happen from click handlers, so this should be allowed, but swallow
  // the rejection just in case (e.g. reduced-motion / restrictive setups).
  node.play().catch(() => {});
}

export function restoreMiniWindow(rootId: string) {
  const win = document.getElementById(rootId);
  if (!win) return;
  playSound('restore');
  win.style.display = '';
  win.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
  win.style.opacity = '0';
  win.style.transform += ' scale(0.94)';
  void win.offsetWidth; // force reflow so the transition actually plays
  win.style.opacity = '1';
  win.style.transform = win.style.transform.replace(' scale(0.94)', '');
  zCounter += 1;
  win.style.zIndex = String(zCounter);
  document.dispatchEvent(new CustomEvent('mini-window:restored', { detail: { id: rootId } }));
}

export function initMiniWindow(rootId: string) {
  const win = document.getElementById(rootId);
  if (!win || win.dataset.bound) return;
  win.dataset.bound = '1';

  const handle = win.querySelector<HTMLElement>('[data-drag-handle]');
  const closeBtn = win.querySelector<HTMLButtonElement>('[data-mini-close]');
  const maximizeBtn = win.querySelector<HTMLButtonElement>('[data-mini-maximize]');
  const resizeHandle = win.querySelector<HTMLElement>('[data-resize-handle]');
  const href = maximizeBtn?.dataset.href ?? '/';

  function bringToFront() {
    zCounter += 1;
    win!.style.zIndex = String(zCounter);
  }
  win.addEventListener('pointerdown', bringToFront);

  // ---- drag ----
  let dragging = false;
  let startX = 0, startY = 0, startLeft = 0, startTop = 0;
  let dragMoved = false;

  function onPointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    dragging = true;
    dragMoved = false;
    win!.classList.add('is-dragging');
    const rect = win!.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;
    startX = e.clientX;
    startY = e.clientY;
    win!.style.transform = 'none';
    win!.style.left = `${startLeft}px`;
    win!.style.top = `${startTop}px`;
    handle!.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
    let newLeft = startLeft + dx;
    let newTop = startTop + dy;
    const maxLeft = window.innerWidth - win!.offsetWidth;
    const maxTop = window.innerHeight - win!.offsetHeight;
    newLeft = Math.max(0, Math.min(maxLeft, newLeft));
    newTop = Math.max(0, Math.min(maxTop, newTop));
    win!.style.left = `${newLeft}px`;
    win!.style.top = `${newTop}px`;
  }
  function onPointerUp() {
    dragging = false;
    win!.classList.remove('is-dragging');
  }

  handle?.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  // ---- double-click / double-tap the titlebar to maximize ----
  // Native 'dblclick' covers desktop double-click. For touch, track taps
  // manually since touch doesn't fire 'dblclick' consistently everywhere.
  let lastTapTime = 0;
  handle?.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (dragMoved) return;
    maximize();
  });
  handle?.addEventListener('touchend', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (dragMoved) return;
    const now = Date.now();
    if (now - lastTapTime < DOUBLE_TAP_MS) {
      e.preventDefault();
      maximize();
    }
    lastTapTime = now;
  });

  // ---- resize (bottom-right handle) ----
  if (resizeHandle) {
    let resizing = false;
    let rStartX = 0, rStartY = 0, rStartW = 0, rStartH = 0;

    resizeHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      resizing = true;
      bringToFront();
      const rect = win!.getBoundingClientRect();
      rStartX = e.clientX;
      rStartY = e.clientY;
      rStartW = rect.width;
      rStartH = rect.height;
      win!.style.transform = 'none';
      win!.style.left = `${rect.left}px`;
      win!.style.top = `${rect.top}px`;
      win!.classList.add('is-resizing');
      resizeHandle.setPointerCapture(e.pointerId);
    });
    resizeHandle.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      const dx = e.clientX - rStartX;
      const dy = e.clientY - rStartY;
      const rect = win!.getBoundingClientRect();
      const maxW = window.innerWidth - rect.left;
      const maxH = window.innerHeight - rect.top;
      const newW = Math.max(MIN_WIDTH, Math.min(maxW, rStartW + dx));
      const newH = Math.max(MIN_HEIGHT, Math.min(maxH, rStartH + dy));
      win!.style.width = `${newW}px`;
      win!.style.height = `${newH}px`;
    });
    resizeHandle.addEventListener('pointerup', () => {
      resizing = false;
      win!.classList.remove('is-resizing');
    });
  }

  // ---- close: fades this window out for the current visit ----
  closeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    playSound('close');
    win!.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    win!.style.opacity = '0';
    win!.style.transform += ' scale(0.9)';
    setTimeout(() => {
      win!.style.display = 'none';
      document.dispatchEvent(
        new CustomEvent('mini-window:closed', { detail: { id: rootId } })
      );
    }, 200);
  });

  // ---- maximize: grow to fill viewport, then navigate ----
  function maximize() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      window.location.href = href;
      return;
    }
    const rect = win!.getBoundingClientRect();
    win!.style.transform = 'none';
    win!.style.left = `${rect.left}px`;
    win!.style.top = `${rect.top}px`;
    win!.style.width = `${rect.width}px`;
    win!.style.height = `${rect.height}px`;

    void win!.offsetWidth; // force reflow before animating

    win!.classList.add('is-maximizing');
    win!.style.top = '0px';
    win!.style.left = '0px';
    win!.style.width = '100vw';
    win!.style.height = '100vh';
    win!.style.borderRadius = '0px';

    let navigated = false;
    const go = () => {
      if (navigated) return;
      navigated = true;
      window.location.href = href;
    };
    win!.addEventListener('transitionend', go, { once: true });
    setTimeout(go, 500);
  }

  maximizeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    maximize();
  });

  // whole-window click (outside buttons/drag handle/resize handle) also opens the target
  win.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if ((e.target as HTMLElement).closest('[data-drag-handle]')) return;
    if ((e.target as HTMLElement).closest('[data-resize-handle]')) return;
    window.location.href = href;
  });
}
