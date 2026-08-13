// Shared "minimize" behavior for the real full-page layouts (Work,
// Journal, Wildlife). Clicking [data-minimize] shrinks the page's root
// window element toward the dot's position, then navigates to "/".
//
// windowSelector: CSS selector for the element to animate (e.g. ".ide",
// ".book__sheet", ".wild__window"). That element must have a class
// toggled on to trigger a CSS transition/animation named in your
// stylesheet — this script adds/relies on the class "is-minimizing".

export function initMinimizeToIndex(windowSelector: string) {
  const btn = document.querySelector<HTMLButtonElement>('[data-minimize]');
  const win = document.querySelector<HTMLElement>(windowSelector);
  if (!btn || !win || btn.dataset.bound) return;
  btn.dataset.bound = '1';

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      window.location.href = '/';
      return;
    }

    const dotRect = btn.getBoundingClientRect();
    const winRect = win.getBoundingClientRect();
    const originX = ((dotRect.left + dotRect.width / 2 - winRect.left) / winRect.width) * 100;
    const originY = ((dotRect.top + dotRect.height / 2 - winRect.top) / winRect.height) * 100;

    win.style.transformOrigin = `${originX}% ${originY}%`;
    win.classList.add('is-minimizing');

    win.addEventListener(
      'transitionend',
      () => { window.location.href = '/'; },
      { once: true }
    );
    win.addEventListener(
      'animationend',
      () => { window.location.href = '/'; },
      { once: true }
    );
    // fallback in case neither event fires
    setTimeout(() => { window.location.href = '/'; }, 500);
  });
}
