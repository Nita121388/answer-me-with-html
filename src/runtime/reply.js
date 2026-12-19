// Answer on the page: every panel gets a Comment box, and the Reply button collects the ask answers, the comments and the remarks
// into one Markdown reply (replyText) to copy back to the agent. Answers and comments stay in localStorage across reloads.
// The remark script (remark.js) adds the blocks the reader marked, through window.__amRemarkData, and tells this script about a change
// with an "am-remark-change" event on the document.
// The Reply sheet shows the reply drawn (replyViewHtml) with the Markdown that Copy copies under a fold. Once the reader has given any
// input, a bar at the bottom of the page shows the counts and copies the reply in one click, so there is no trip to the top-right button.
const replyBtn = document.querySelector('[data-am="reply"]');
const COMMENT_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
if (replyBtn) {
  const ui = JSON.parse(replyBtn.dataset.ui);
  const storeKey = `am-reply:${location.pathname}`;
  // A page served by `am serve` runs without localStorage and the phone may discard its tab, so it keeps the answers on the
  // server: data-am-save names the write route and data-am-state carries what the server already holds for this page version.
  const serve = (() => {
    const { amSave: save, amState: state } = document.body?.dataset ?? {};
    if (!save) return null;
    try {
      return { save, restored: state ? JSON.parse(state) : null };
    } catch {
      return { save, restored: null };
    }
  })();
  let saveTimer = null;
  let pendingPatch = null;
  const sendSave = (patch) => {
    fetch(serve.save, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch), keepalive: true })
      .catch(() => {}); // a page that cannot reach the server keeps its state until it closes, as before
  };
  // Typing must not put one request per keystroke on the server; localStorage is written at once, the network follows.
  const saveSoon = (patch) => {
    clearTimeout(saveTimer);
    pendingPatch = patch;
    saveTimer = setTimeout(() => {
      pendingPatch = null;
      sendSave(patch);
    }, 400);
  };
  // A hidden or closing page sends the change it still holds, before the timer can run.
  const flushSave = () => {
    if (!pendingPatch) return;
    clearTimeout(saveTimer);
    sendSave(pendingPatch);
    pendingPatch = null;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
  });
  window.addEventListener('pagehide', flushSave);
  // A sub-panel is a board of its own ({nest}): it takes a comment button like a panel does, and its comment names it.
  // A preview may draw a mock panel; it gets no comment box and cannot shadow the real panel's id.
  const panels = [...document.querySelectorAll('.am-panel, .am-subpanel')].filter((panel) => !panel.closest('.am-ask-preview'));
  // An ask inside a preview is part of the drawing, not a decision of the page.
  const asks = [...document.querySelectorAll('.am-ask')].filter((a) => !a.closest('.am-ask-preview'));
  // Answers are saved by question text, so they still match after am patch has renumbered the asks.
  // Page text without the word joiners a right-to-left page puts after a Hebrew prefix hyphen (src/bidi.js): the reply and the saved
  // answers hold the text as the draft wrote it, a formula too (src/runtime/math-text.js).
  const WJ = new RegExp(String.fromCharCode(0x2060), 'g');
  const textOf = (el) => el && textWithMath(el).replace(WJ, '').trim();
  const keyOf = (ask) => textOf(ask.querySelector('legend')) ?? ask.dataset.ask;
  const touched = new Set();
  const boxes = new Map();
  // The opener that shows a board's comment box (the sheet's Jump button reaches for it from outside the loop).
  const openers = new Map();
  // The bar is built below with the sheet; the handlers that change the counts only call this.
  let refreshBar = () => {};
  // The textarea a failed copy keeps selected, so the reader can still use the keyboard shortcut.
  let stuck = null;

  const load = () => {
    if (serve?.restored?.reply) return serve.restored.reply;
    try {
      return JSON.parse(localStorage.getItem(storeKey)) || {};
    } catch {
      return {};
    }
  };
  const save = () => {
    const state = {
      asks: Object.fromEntries(asks.map((a) => [keyOf(a), { picked: picked(a), touched: touched.has(a) }])),
      comments: Object.fromEntries([...boxes].map(([id, box]) => [id, box.value]).filter(([, text]) => text.trim())),
    };
    try {
      localStorage.setItem(storeKey, JSON.stringify(state));
    } catch {
      // Storage may be off (private window, file:// policy); answers then last until the page closes.
    }
    if (serve) saveSoon({ reply: state });
  };
  // A preview can hold a mock form; those controls are a picture, not the reader's answer.
  const inputsOf = (ask) => [...ask.querySelectorAll('input')].filter((i) => !i.closest('.am-ask-preview'));
  const picked = (ask) => inputsOf(ask).filter((i) => i.checked).map((i) => i.value);
  // The nearest board: a panel or a sub-panel. An ask or a comment inside a sub-panel names that sub-panel (A1), not the
  // panel around it (A) — the same board a remark names (src/runtime/remark.js, panelOf), so one reply speaks of one place.
  const panelOf = (el) => {
    const panel = el.closest('.am-panel, .am-subpanel');
    return { id: panel?.id.replace(/^panel-/, '') ?? '', title: textOf(panel?.querySelector('.am-panel-head :is(h2, h3)')) ?? '' };
  };

  const saved = load();
  for (const ask of asks) {
    const inputs = inputsOf(ask);
    const state = saved.asks?.[keyOf(ask)];
    // A saved answer applies only while every picked option still exists on the page, and only if the reader clicked: older versions started
    // with the suggestion selected and saved it untouched, and that state must come back unselected.
    if (state?.touched && Array.isArray(state.picked) && state.picked.every((v) => inputs.some((i) => i.value === v))) {
      for (const input of inputs) input.checked = state.picked.includes(input.value);
      touched.add(ask);
    }
    // A click counts even on the option that is already picked: the reader confirms the suggestion.
    const answer = (e) => {
      if (e?.target?.closest?.('.am-ask-preview')) return;
      touched.add(ask);
      save();
      refreshBar();
    };
    ask.addEventListener('change', answer);
    ask.addEventListener('click', (e) => { if (e.target.matches('input')) answer(e); });
    // In cards the whole card looks clickable, so a click on its preview picks the option too. A control in the drawing is not the answer.
    ask.addEventListener('click', (e) => {
      if (!ask.classList.contains('am-ask--cards')) return;
      if (!e.target.closest?.('.am-ask-preview') || e.target.closest('input, button, a, select, textarea, summary, label')) return;
      const input = e.target.closest('.am-ask-card')?.querySelector('input');
      if (!input) return;
      const wasPicked = input.checked;
      input.click();
      // A radio that is already on sends no change event, and the click still confirms the suggestion.
      if (wasPicked && input.type === 'radio') answer();
    });
  }

  // Every board gets the button: the head of a panel (a summary when it folds) takes it, and the comment box hangs on the
  // board itself, outside the <details>, so a folded board still shows the box and a click on the button never folds it.
  for (const panel of panels) {
    const id = panel.id.replace(/^panel-/, '');
    // An icon only: narrow panels have no room for a word next to the title.
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'am-comment-btn', title: ui.comment, innerHTML: COMMENT_ICON });
    btn.setAttribute('aria-label', `${ui.comment} ${id}`);
    btn.setAttribute('aria-expanded', 'false');
    const wrap = Object.assign(document.createElement('div'), { className: 'am-comment', hidden: true });
    const box = Object.assign(document.createElement('textarea'), { rows: 3, placeholder: ui.commentHint, value: saved.comments?.[id] ?? '' });
    box.setAttribute('aria-label', `${ui.comment} ${id}`);
    wrap.append(box);
    const show = (open) => {
      wrap.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', () => {
      show(wrap.hidden);
      if (!wrap.hidden) box.focus();
    });
    box.addEventListener('input', () => {
      btn.classList.toggle('am-comment-btn--on', Boolean(box.value.trim()));
      save();
      refreshBar();
    });
    btn.classList.toggle('am-comment-btn--on', Boolean(box.value.trim()));
    // The board's own fold (src/templates/panel.js): the wrap hangs on the board, outside the <details>, so the fold alone leaves
    // the box open under the folded head. A board that starts folded ({collapsed}) starts with its box closed too, the way a fold
    // takes an open box with it; a page that comes back into a stored fold closes it the same way, through the toggle below.
    const fold = panel.querySelector(':scope > details.am-fold');
    // comments_open opens every box on load; a board that starts folded keeps its box closed, the way the fold takes it.
    if (ui.commentsOpen || (box.value.trim() && fold?.open !== false)) show(true);
    // A fold takes the box with it. Opening the board does not bring the box back: the reader clicks the button again, whose filled
    // icon and accent color still say the note is there. The box is part of the board's height, so this listener registers before
    // fold.js runs (src/runtime/compose.js): its own toggle handler then plans the sheet and holds the reader's place from heights
    // that are already final.
    fold?.addEventListener('toggle', () => {
      if (!fold.open && !wrap.hidden) show(false);
    });
    (panel.querySelector('.am-panel-head') ?? panel).append(btn);
    panel.append(wrap);
    boxes.set(id, box);
    openers.set(id, () => show(true));
  }

  const sheet = document.createElement('dialog');
  sheet.className = 'am-reply';
  sheet.setAttribute('aria-label', ui.title);
  sheet.innerHTML = '<div class="am-reply-head"><strong></strong><span></span></div><div class="am-reply-view" tabindex="0"></div><details class="am-reply-raw"><summary></summary><textarea readonly rows="10"></textarea></details><div class="am-reply-actions"><button type="button" class="am-btn" data-act="copy"></button><button type="button" class="am-btn" data-act="close"></button></div>';
  sheet.querySelector('strong').textContent = ui.title;
  sheet.querySelector('span').textContent = ui.hint;
  sheet.querySelector('summary').textContent = ui.raw;
  const view = sheet.querySelector('.am-reply-view');
  const raw = sheet.querySelector('details');
  const text = sheet.querySelector('textarea');
  const copy = sheet.querySelector('[data-act="copy"]');
  const close = sheet.querySelector('[data-act="close"]');
  copy.textContent = ui.copy;
  close.textContent = ui.close;
  document.body.append(sheet);
  const shut = () => (sheet.close ? sheet.close() : sheet.removeAttribute('open'));

  const compose = () => {
    const decisions = asks.map((ask) => ({
      panel: panelOf(ask).id,
      question: textOf(ask.querySelector('legend')) ?? '',
      picked: picked(ask),
      suggested: inputsOf(ask).filter((i) => i.hasAttribute('data-suggested')).map((i) => i.value),
      touched: touched.has(ask),
    }));
    const comments = [...boxes].map(([id, box]) => ({ panel: id, id, title: panelOf(box).title, text: box.value }));
    const remarks = window.__amRemarkData?.() ?? [];
    const empty = !decisions.length && !comments.some((c) => c.text.trim()) && !remarks.length;
    const title = textOf(document.querySelector('.am-head h1')) ?? document.title;
    return empty ? '' : replyLines({ title, decisions, comments, remarks, ui, rtl: document.documentElement.dir === 'rtl' });
  };
  const composeText = () => replyLinesText(compose());

  // A Jump button in the preview takes the reader back to where the entry came from: the comment box it was written in, or the
  // block or words the mark is on (remark.js finds those, and this script scrolls). The sheet closes first, because the page under a
  // modal dialog is inert: nothing on it can be scrolled or focused until the dialog is gone. A target the page no longer has (a
  // block `am patch` removed) leaves the sheet open, where the reader still is.
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A ring for a moment, so the reader sees which block or box the reply line meant.
  const land = (el) => {
    el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    el.classList.remove('am-land');
    void el.offsetWidth; // a second jump to the same place restarts the ring
    el.classList.add('am-land');
    setTimeout(() => el.classList.remove('am-land'), 1600);
  };

  // A Clear button in the preview drops one entry: a comment empties its panel box, a mark drops that one mark through
  // remark.js. Both then rebuild the reply, so the drawn sheet and the copied text stay the same text.
  view.addEventListener('click', (e) => {
    const hit = e.target.closest?.('.am-rv-clear, .am-rv-jump');
    if (!hit) return;
    const ref = hit.closest('.am-rv-entry')?.dataset.ref ?? '';
    if (hit.classList.contains('am-rv-jump')) {
      const box = ref.startsWith('c') ? boxes.get(ref.slice(1)) : null;
      const marked = ref.startsWith('r') ? window.__amRemarkGoto?.(Number(ref.slice(1))) : null;
      if (!box && !marked) return;
      shut();
      if (box) {
        openers.get(ref.slice(1))?.();
        land(box.closest('.am-comment') ?? box);
        // The caret goes to the end of what the reader wrote, so typing continues the comment instead of starting a new one.
        box.setSelectionRange(box.value.length, box.value.length);
        box.focus({ preventScroll: true }); // the box was just scrolled to; the caret must not move the page again
      } else land(marked);
      return;
    }
    if (ref.startsWith('c')) {
      const box = boxes.get(ref.slice(1));
      if (box) {
        box.value = '';
        box.dispatchEvent(new Event('input', { bubbles: true }));
        // The nearest board's own button: a sub-panel comment must not light the panel's button above it.
        const owner = box.closest('.am-panel, .am-subpanel')?.querySelector('.am-comment-btn');
        owner?.classList.remove('am-comment-btn--on');
      }
    } else if (ref.startsWith('r')) {
      window.__amRemarkDrop?.(Number(ref.slice(1)));
    }
    render(false);
  });

  // The text goes through the clipboard API; a page the browser treats as insecure (file://) falls back to selecting a temporary
  // textarea, because the sheet's own textarea can sit inside a closed fold, where it cannot be selected.
  // That fallback reports whether it worked. When it does not, the text stays selected (so Cmd/Ctrl+C still copies it) and the
  // button says what to do instead of showing the "Copied ✓" label the reader cannot trust.
  const copyText = async (str, btn) => {
    stuck?.remove();
    stuck = null;
    try {
      await navigator.clipboard.writeText(str);
      // The close_after_reply script (close-after-reply.js) closes the tab once the reply is on the clipboard.
      document.dispatchEvent(new Event('am-reply-copied'));
    } catch {
      const tmp = Object.assign(document.createElement('textarea'), { value: str });
      tmp.style.cssText = 'position:fixed;top:-100px;opacity:0';
      // Inside the sheet while it is open: while a modal dialog is open the rest of the document cannot take focus, so a textarea
      // in the body can be selected but not focused, and the keyboard shortcut the reader is told to press would copy nothing.
      // The bottom bar copies while the sheet is closed, and a closed dialog is not rendered, so there the textarea goes in the body.
      (sheet.open ? sheet : document.body).append(tmp);
      tmp.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      if (!copied) {
        stuck = tmp;
        btn.textContent = ui.copyFailed;
        setTimeout(() => { btn.textContent = ui.copy; }, 3000);
        return;
      }
      tmp.remove();
    }
    btn.textContent = ui.done;
    setTimeout(() => { btn.textContent = ui.copy; }, 1400);
  };

  // Draw the sheet from the current state. `open` also shows it; a Clear button in the preview calls just this, so dropping one
  // entry redraws the sheet where the reader already is. A modal dialog that is already open throws on a second showModal.
  const render = (fresh = false) => {
    const lines = compose();
    const scrolled = view.scrollTop;
    if (lines) view.innerHTML = replyLinesHtml(lines, ui);
    else view.textContent = ui.empty;
    // A sheet the reader just opened starts at the top; a sheet a Clear button redrew stays where they were reading.
    view.scrollTop = fresh ? 0 : scrolled;
    const reply = replyLinesText(lines);
    text.value = reply;
    raw.hidden = !reply;
    copy.disabled = !reply;
    if (fresh) (reply ? copy : close).focus();
  };
  const open = () => {
    render(true);
    raw.open = false;
    if (!sheet.open) {
      if (sheet.showModal) sheet.showModal();
      else sheet.setAttribute('open', '');
    }
  };
  replyBtn.addEventListener('click', open);
  close.addEventListener('click', shut);
  // A failed copy leaves the text selected for Cmd/Ctrl+C; closing the sheet drops that textarea.
  sheet.addEventListener('close', () => { stuck?.remove(); stuck = null; });
  copy.addEventListener('click', () => copyText(text.value, copy));

  const bar = Object.assign(document.createElement('div'), { className: 'am-reply-bar', hidden: true });
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', ui.title);
  const summary = Object.assign(document.createElement('span'), { className: 'am-reply-bar-count' });
  summary.setAttribute('aria-live', 'polite');
  const preview = Object.assign(document.createElement('button'), { type: 'button', className: 'am-btn', textContent: ui.preview });
  const barCopy = Object.assign(document.createElement('button'), { type: 'button', className: 'am-btn am-btn--reply', textContent: ui.copy });
  preview.addEventListener('click', open);
  barCopy.addEventListener('click', () => copyText(composeText(), barCopy));
  bar.append(summary, preview, barCopy);
  document.body.append(bar);

  // The bar shows only the counts that are above zero, and only once there is any input at all.
  refreshBar = () => {
    const counts = {
      answered: touched.size,
      comments: [...boxes.values()].filter((box) => box.value.trim()).length,
      remarks: (window.__amRemarkData?.() ?? []).length,
    };
    const parts = Object.entries(counts).filter(([, n]) => n > 0).map(([kind, n]) => ui.count[kind].replace('{n}', n));
    summary.textContent = parts.join(' · ');
    bar.hidden = !parts.length;
    document.body.classList.toggle('am-has-reply-bar', parts.length > 0);
  };
  document.addEventListener('am-remark-change', () => refreshBar());
  // Saved remarks are restored by remark.js, which runs after this script in the same <script> element: its data is not there yet.
  // A microtask runs when that whole element has finished, so the first count includes them.
  queueMicrotask(() => refreshBar());
}
