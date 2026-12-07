// Foldable code blocks (every code block, src/code.js). The markup needs no script to open and close (a native <details>, its header
// the <summary>), so this file adds the three things the markup cannot do alone: printing opens every block (a closed
// <details> hides its code from paper too, exactly as a folded tree node does in src/runtime/tree-fold.js), a fold tells the
// sheet layout to plan its rows again (a folded block is its header high, so every row height changes, as a folded panel does
// in src/runtime/fold.js), and the page keeps the place the reader is looking at.
// A click on the Copy button inside the summary copies and does not fold the block: browsers disagree on whether a click on
// an interactive element inside a <summary> toggles it, so the fold is asked for and then cancelled.
(() => {
  const folds = [...document.querySelectorAll('.am-code-fold')];
  if (!folds.length) return;

  // ── Printing never shows a closed block's code: open them all, then put the reader's own folds back ──
  // Browsers disagree on which of the `beforeprint` event and the print media query fires first, or at all, so both are
  // handled; both are idempotent, as in src/runtime/fold.js and src/runtime/tree-fold.js.
  const before = new Map();
  const openAll = () => {
    if (before.size) return;
    for (const fold of folds) {
      before.set(fold, fold.open);
      fold.open = true;
      shown.set(fold, true);
    }
  };
  const restoreAll = () => {
    if (!before.size) return;
    for (const [fold, open] of before) {
      fold.open = open;
      shown.set(fold, open);
    }
    before.clear();
    replan();
  };
  addEventListener('beforeprint', openAll);
  addEventListener('afterprint', restoreAll);
  const printQuery = matchMedia('print');
  printQuery.addEventListener('change', (e) => (e.matches ? openAll() : restoreAll()));

  // ── A fold changes the height of the panel that holds the block, so the sheet plans its rows again (#361) ──
  const replan = () => window.dispatchEvent(new Event('am-replan'));

  // What each fold showed to start with. A browser also fires `toggle` for a <details> that starts open, and a programmatic
  // open may fire one more; neither is a choice. Only a state that differs from the shown one replans the page.
  const shown = new Map(folds.map((fold) => [fold, fold.open]));

  // The reader's place on the page, read before the height changes (the `toggle` event arrives after it): the panel that
  // holds the block goes back where it was, so the header stays under the pointer and the text below it does not jump.
  let anchor = null;
  for (const fold of folds) {
    fold.addEventListener('click', (e) => {
      const control = e.target.closest?.('button, a, input, textarea, select, label');
      if (control && fold.querySelector('summary')?.contains(control)) {
        e.preventDefault();
        return;
      }
      if (control) return;
      const panel = fold.closest('.am-panel, .am-subpanel');
      const top = panel?.getBoundingClientRect().top;
      anchor = panel && top >= -4 ? { el: panel, top } : null;
    }, true);
    fold.addEventListener('toggle', () => {
      if (shown.get(fold) === fold.open) return;
      shown.set(fold, fold.open);
      const held = anchor;
      anchor = null;
      replan();
      if (held && held.el.isConnected) {
        const moved = held.el.getBoundingClientRect().top - held.top;
        if (Math.abs(moved) >= 1) window.scrollBy(0, moved);
      }
    });
  }
})();
