// Remark mode: the reader turns it on, clicks a block or picks words, and writes one line of note in a single input.
// A block mark shows as a bar and a note chip inside the block; a word mark as a highlight. Marks live in localStorage like panel
// comments, and the Reply button carries them back: reply.js calls window.__amRemarkData, and replyText writes the Remarks section.
// New marks carry no kind (''); a record saved before kinds were dropped keeps its own and still reads, chip and reply label alike.
(() => {
  const btn = document.querySelector('[data-am="remark"]');
  if (!btn) return;
  const ui = JSON.parse(btn.dataset.ui);
  // The kinds an older page could store. New marks carry none, but a stored record that has one keeps it: the chip and the reply
  // still label it with the same words.
  const LEGACY_KINDS = ['suggestion', 'keep', 'question', 'concern'];
  const storeKey = `am-remark:${location.pathname}`;
  // A page served by `am serve` has no localStorage and the phone may discard its tab; it keeps the marks on the server, in the
  // same record as the answers (reply.js), so a re-opened page finds them again.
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
      .catch(() => {});
  };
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
  // The one definition of a block a reader can mark: the content under <main>. The page and panel titles are left out, because the
  // reply reads them as text; a panel has its Comment button.
  // A $$ block on its own is a div; a $$ formula inside a sentence is a span of its paragraph.
  // A foldable tree row is in it too (```tree list fold, src/components/tree.js): a leaf was already in it as an li, and the row of
  // a node that folds is the summary the reader would ask about, so it takes its note as well.
  const BLOCK = 'main :is(h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,table,dd,dt,figure,div.am-math-block,.am-tree-fold > summary):not(.am-head *, .am-panel-head *, .am-toc *)';
  // A click on these does what it always did.
  const LIVE = '.am-remark-pop, .am-annot-float, .am-toolbar, a, button, input, textarea, select, label';
  const blockAt = (target) => (target.closest(LIVE) ? null : target.closest(BLOCK));

  const WJ = new RegExp(String.fromCharCode(0x2060), 'g'); // word joiners of a right-to-left page (src/bidi.js); not part of the draft's text
  // A narrow horizontal timeline shows its date and title inline (src/themes/base.css). They stay parts of their own, so a block key
  // does not change with the width of the window (#194).
  const OWN_BOX = '.am-timeline--h .am-tl-when, .am-timeline--h .am-tl-title';
  const inlineBox = new WeakMap();
  const isInline = (el) => {
    if (!inlineBox.has(el)) inlineBox.set(el, !el.matches(OWN_BOX) && getComputedStyle(el).display.startsWith('inline'));
    return inlineBox.get(el);
  };
  // The page text of a block, text node by text node: the one traversal that blockText joins and that the text annotations
  // (src/runtime/annot.js) index. Lead is the space that stands where a line, a cell or a timeline part begins.
  const walkText = (el, visit) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      // The note chip of a block mark and the number of a text mark are the reader's furniture, not the draft's words: neither is
      // part of the page text, or painting a mark would change the text the next mark is measured against.
      if (node.parentElement.closest('.am-mark-note, .am-annot-n')) continue;
      let box = formulaOf(node) ?? node.parentElement;
      while (box !== el && isInline(box)) box = box.parentElement;
      const lead = last && box !== last ? ' ' : '';
      last = box;
      visit(node, lead, nodeText(node).replace(WJ, ''));
    }
  };
  const blockText = (el) => {
    let text = '';
    walkText(el, (node, lead, piece) => { text += lead + piece; });
    return text;
  };

  // The nearest board, so a remark on text inside a sub-panel names that sub-panel (A1) and not the panel around it (A).
  const panelOf = (el) => (el.closest('.am-panel, .am-subpanel')?.id ?? '').replace(/^panel-/, '');
  // Block keys, in page order. Built when first needed: a page nobody marked pays nothing.
  let keys = null;
  const keyMap = () => {
    if (!keys) {
      const blocks = [...document.querySelectorAll(BLOCK)];
      const ids = occurrenceKeys(blocks.map((el) => `${panelOf(el)}|${el.localName}|${fingerprint(blockText(el))}`));
      keys = new Map(blocks.map((el, i) => [el, ids[i]]));
    }
    return keys;
  };

  // A stored record with start and end is a text mark (the words inside one block); one without is a block mark, which is what
  // every page marked before text marks existed holds.
  const isAnnot = (m) => Number.isInteger(m?.start) && Number.isInteger(m?.end) && typeof m?.quote === 'string';
  const annotId = (a) => `${a.key}\u0001${a.start}-${a.end}`;
  const usable = (m) => typeof m?.key === 'string' && (isAnnot(m) || m.kind === '' || LEGACY_KINDS.includes(m.kind));
  const load = () => {
    const restored = serve?.restored?.remark;
    if (Array.isArray(restored)) return restored.filter(usable);
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey));
      return Array.isArray(saved) ? saved.filter(usable) : [];
    } catch {
      return [];
    }
  };
  const storedMarks = load();
  // A mark whose block is gone from the page stays stored (it may return with `am patch`); it is neither painted nor sent.
  const marks = new Map(storedMarks.filter((m) => !isAnnot(m)).map((m) => [m.key, { key: m.key, kind: m.kind, note: String(m.note ?? '') }]));
  // A text mark names the words inside a block. It is kept in the same place as a block mark, so one Clear all and one serve
  // record carry both, and a page marked before text marks existed still reads.
  const annots = new Map(storedMarks.filter(isAnnot).map((m) => [annotId(m), {
    key: m.key,
    start: m.start,
    end: m.end,
    quote: String(m.quote),
    prefix: String(m.prefix ?? ''),
    suffix: String(m.suffix ?? ''),
    kind: String(m.kind ?? ''),
    note: String(m.note ?? ''),
  }]));
  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'am-btn am-btn--remark-clear';
  clearBtn.textContent = ui.clear;
  // Clear all drops saved marks, so it shows while any exists.
  const toClear = () => marks.size + annots.size;
  const showClear = () => { clearBtn.hidden = toClear() === 0; };
  btn.insertAdjacentElement('afterend', clearBtn);
  let clearTimer = null;
  let clearArmed = false;
  const resetClear = () => {
    if (clearTimer !== null) clearTimeout(clearTimer);
    clearTimer = null;
    clearArmed = false;
    clearBtn.classList.remove('is-armed');
    clearBtn.textContent = ui.clear;
    showClear();
  };
  const armClear = () => {
    clearArmed = true;
    clearBtn.classList.add('is-armed');
    clearBtn.textContent = ui.clearConfirm.replace('{n}', toClear());
    clearTimer = setTimeout(resetClear, 4000);
  };
  clearBtn.addEventListener('click', () => {
    if (!clearArmed) {
      armClear();
      return;
    }
    for (const el of document.querySelectorAll('.am-mark')) unpaint(el);
    marks.clear();
    // Text marks go with the block marks: one Clear all empties the page.
    unpaintAnnots();
    annots.clear();
    try {
      localStorage.removeItem(storeKey);
    } catch {
      // Storage may be off (private window, a sandboxed page); the in-memory marks still clear.
    }
    if (serve) saveSoon({ remark: [] });
    resetClear();
    document.dispatchEvent(new Event('am-remark-change'));
  });
  const allMarks = () => [...marks.values(), ...annots.values()];
  const save = () => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(allMarks()));
    } catch {
      // Storage may be off (private window, a sandboxed page); marks then last until the page closes.
    }
    if (serve) saveSoon({ remark: allMarks() });
    // The reply bar (reply.js) shows the number of marks.
    document.dispatchEvent(new Event('am-remark-change'));
    showClear();
  };

  // The chip is the note, and the kind too when the record predates the bare input. A mark saved today always has a note: an input
  // emptied takes the mark off.
  const chip = (el, mark) => {
    const note = document.createElement(el.localName === 'table' ? 'caption' : 'span');
    note.className = 'am-mark-note';
    if (mark.kind) {
      const kind = document.createElement('b');
      kind.textContent = ui.kinds[mark.kind] ?? mark.kind;
      note.append(kind, mark.note ? ` ${mark.note}` : '');
    } else {
      note.textContent = mark.note;
    }
    return note;
  };
  const clearChip = (el) => el.querySelector(':scope > .am-mark-note')?.remove();
  const paint = (el, mark) => {
    clearChip(el);
    el.classList.add('am-mark');
    if (mark.kind) el.dataset.kind = mark.kind;
    else delete el.dataset.kind;
    // Inside the block, so a list item stays a child of its list. A table takes it as its caption; a list item with a sub-list shows
    // it under its own text, before the sub-list.
    const sub = el.querySelector(':scope > ul, :scope > ol');
    if (el.localName === 'table') el.prepend(chip(el, mark));
    else if (sub) sub.before(chip(el, mark));
    else el.append(chip(el, mark));
  };
  const unpaint = (el) => {
    clearChip(el);
    el.classList.remove('am-mark');
    delete el.dataset.kind;
  };
  showClear();
  if (marks.size) for (const [el, key] of keyMap()) if (marks.has(key)) paint(el, marks.get(key));

  // ---- Text marks: the reader picks words and tags them, instead of tagging the whole block ----
  // A text mark keeps its place in the block's page text (the maths live in src/runtime/annot-text.js): the block is named by
  // its key and the words by their offsets, so a render pays them back, and a block that changed finds them again by the text.

  const WJ_CHAR = String.fromCharCode(0x2060);
  // Where each character of the page text sits in the node's own text, plus the end: a word joiner is not page text, so offset
  // n of the page text is not offset n of the node.
  const rawOffsets = (data) => {
    const map = [];
    for (let i = 0; i < data.length; i += 1) if (data[i] !== WJ_CHAR) map.push(i);
    map.push(data.length);
    return map;
  };
  // The offset inside a node's own text for a position in its page text, which starts after the space that opens a line.
  const rawPos = (node, at, leadLen) => {
    const map = rawOffsets(node.data);
    return map[Math.min(map.length - 1, Math.max(0, at - leadLen))];
  };
  // The segments of a block, each with the length of the space that starts it: annot-text counts that space, so the caller does too.
  const segmentsOf = (el) => {
    const segments = [];
    walkText(el, (node, lead, piece) => segments.push({ id: node, text: lead + piece, lead: lead.length }));
    return segments;
  };
  const annotIndex = (el) => {
    const segments = segmentsOf(el);
    return {
      index: indexSegments(segments.map((s) => ({ id: s.id, text: s.text }))),
      lead: new Map(segments.map((s) => [s.id, s.lead])),
      text: segments.map((s) => s.text).join(''),
    };
  };
  // Where a range sits in the block's page text. A formula reads as its TeX, which is not a copy of its MathML characters, so it
  // is one unit: a range that touches it takes all of it, or none.
  const offsetsOf = (el, range) => {
    const { index, lead } = annotIndex(el);
    const edge = (node, offset, start) => {
      if (node.nodeType === 3) return [node, offset];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      if (start) {
        const first = walker.nextNode();
        return first ? [first, 0] : null;
      }
      let last = null;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) last = n;
      return last ? [last, last.data.length] : null;
    };
    const pos = (at, start) => {
      if (!at) return null;
      const [node, offset] = at;
      const seg = index.find((s) => s.id === node);
      if (!seg) return null;
      const leadLen = lead.get(node) ?? 0;
      const len = seg.text.length - leadLen;
      const before = formulaOf(node) ? (offset > 0 ? len : 0) : rawOffsets(node.data.slice(0, offset)).length - 1;
      return seg.start + leadLen + Math.min(len, Math.max(0, before));
    };
    const from = pos(edge(range.startContainer, range.startOffset, true), true);
    const to = pos(edge(range.endContainer, range.endOffset, false), false);
    if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from) return null;
    return [from, to];
  };

  // Paint every text mark of one block in a single pass.
  //
  // Two things this must not do: nest one mark inside another (two marks that overlap would leave <mark><mark>, and one Clear could
  // not take the inner one out again), and lose the record a painted part belongs to. The painted parts carry the record's own id —
  // its stored key and offsets — not the offsets relocate() found, so a click on the words still finds the record after the page
  // changed.
  //
  // So the ranges of the whole block are worked out first, against the page as it stands, and each overlapping stretch is cut away
  // from the mark painted after it. Only then does the DOM change: per text node, from the end backwards, so wrapping one part never
  // moves the offsets of the parts still to come.
  const subtract = (from, to, taken) => {
    let pieces = [[from, to]];
    for (const [a, b] of taken) {
      const next = [];
      for (const [s, e] of pieces) {
        if (b <= s || a >= e) next.push([s, e]);
        else {
          if (a > s) next.push([s, a]);
          if (b < e) next.push([b, e]);
        }
      }
      pieces = next;
    }
    return pieces.filter(([s, e]) => e > s);
  };
  const paintAnnots = (el, list) => {
    const { index, lead, text } = annotIndex(el);
    const taken = [];  // block-text ranges a mark already covers, in paint order
    const claimed = new Set(); // formulas a mark already covers; a formula cannot be split
    const jobs = [];   // one wrap each: { node, from, to, id, kind, at }
    // The shortest mark paints first, so it keeps its own words whole and the longer mark fills in around it. Either order avoids
    // nesting; this one leaves both marks with something on the page to click and remove, where the longer-first order would leave a
    // fully covered mark invisible and unreachable while it still counted in the reply.
    const byLength = [...list].sort((a, b) => (a.end - a.start) - (b.end - b.start) || a.start - b.start);
    for (const annot of byLength) {
      const place = relocate(text, annot);
      if (!place) continue;
      const id = annotId(annot);
      const pieces = subtract(place[0], place[1], taken);
      if (!pieces.length) continue;
      for (const [s, e] of pieces) {
        taken.push([s, e]);
        for (const part of sliceAt(index, s, e)) {
          const node = part.id;
          const math = formulaOf(node);
          if (math) {
            if (claimed.has(math) || math.classList.contains('am-annot')) continue;
            claimed.add(math);
            math.classList.add('am-annot');
            math.dataset.amAnnot = id;
            if (annot.kind) math.dataset.kind = annot.kind;
            jobs.push({ math, id, kind: annot.kind, at: s });
            continue;
          }
          const leadLen = lead.get(node) ?? 0;
          const from = rawPos(node, part.from, leadLen);
          const to = rawPos(node, part.to, leadLen);
          if (to > from) jobs.push({ node, from, to, id, kind: annot.kind, at: s });
        }
      }
    }
    if (!jobs.length) return;
    // The DOM work, grouped per text node and taken from the end of the node backwards. Wrapping (node, from, to) splits the node
    // into three; every part with a smaller offset sits in the first piece and keeps its position.
    const byNode = new Map();
    for (const job of jobs) {
      if (!job.node) continue;
      if (!byNode.has(job.node)) byNode.set(job.node, []);
      byNode.get(job.node).push(job);
    }
    for (const [node, group] of byNode) {
      group.sort((a, b) => b.from - a.from);
      for (const job of group) {
        const range = document.createRange();
        range.setStart(node, job.from);
        range.setEnd(node, job.to);
        const mark = document.createElement('mark');
        mark.className = 'am-annot';
        mark.dataset.amAnnot = job.id;
        if (job.kind) mark.dataset.kind = job.kind;
        // surroundContents throws when the range crosses an element boundary (a formula's MathML, an inline link). One part that
        // cannot be wrapped must not lose the whole mark, so it is skipped and the rest still paint.
        try {
          range.surroundContents(mark);
          job.el = mark;
        } catch {
          // as above: the other parts of this mark are still worth painting
        }
      }
    }
    // The number goes after the last part of its mark. The numbers themselves are written at the end of paintAllAnnots, in the
    // order the marks sit on the page, so two overlapping marks still read 1 then 2 down the page whatever order they painted in.
    const annotOf = new Map(list.map((a) => [annotId(a), a]));
    const lastPart = new Map();
    for (const job of jobs) {
      const part = job.el ?? job.math;
      if (!part) continue;
      const seen = lastPart.get(job.id);
      if (!seen || job.at >= seen.at) lastPart.set(job.id, { at: job.at, el: part, kind: job.kind });
    }
    for (const [id, part] of lastPart) {
      const annot = annotOf.get(id);
      const sup = document.createElement('sup');
      sup.className = 'am-annot-n';
      sup.dataset.amAnnot = id;
      if (part.kind) sup.dataset.kind = part.kind;
      sup.textContent = '0';  // numbered in paintAllAnnots, in the order the marks sit on the page
      sup.title = annot?.note || ui.kinds[part.kind] || ui.button;
      part.el.after(sup);
    }
  };
  // Take every mark off the page. Marks are unwrapped from the inside out, so a mark that somehow ended up inside another one is
  // still reachable; the loop repeats in case unwrapping one exposed another.
  const unpaintAnnots = () => {
    for (const sup of document.querySelectorAll('sup[data-am-annot]')) sup.remove();
    for (let pass = 0; pass < 4; pass += 1) {
      const marks = [...document.querySelectorAll('mark.am-annot[data-am-annot]')];
      if (!marks.length) break;
      for (const mark of marks.reverse()) mark.replaceWith(...mark.childNodes);
    }
    for (const math of document.querySelectorAll('[data-am-annot]:not(sup):not(mark)')) {
      math.classList.remove('am-annot');
      delete math.dataset.amAnnot;
      delete math.dataset.kind;
    }
  };
  // The block element of every key on the page, in page order: a stored mark names its block by key, and this finds it again.
  const indexByKey = () => {
    const byKey = new Map();
    for (const [el, key] of keyMap()) if (!byKey.has(key)) byKey.set(key, el);
    return byKey;
  };
  // The range of a part of a block's page text, so a click on marked words selects them again. A formula has no character
  // positions, so a range that only covers one has no DOM range to give.
  const rangeOf = (el, place) => {
    const { index, lead } = annotIndex(el);
    const real = sliceAt(index, place[0], place[1]).filter((p) => !formulaOf(p.id));
    if (!real.length) return null;
    const first = real[0];
    const last = real.at(-1);
    const range = document.createRange();
    range.setStart(first.id, rawPos(first.id, first.from, lead.get(first.id) ?? 0));
    range.setEnd(last.id, rawPos(last.id, last.to, lead.get(last.id) ?? 0));
    return range;
  };

  // Page order: the blocks as the page lists them, and inside a block the words in reading order. Each block is painted in one pass
  // (paintAnnots), and the numbers are written once at the end, over the marks the page really shows.
  const paintAllAnnots = () => {
    unpaintAnnots();
    if (!annots.size) return;
    const byKey = indexByKey();
    const order = new Map([...byKey.keys()].map((key, i) => [key, i]));
    const listed = [...annots.values()].filter((a) => byKey.has(a.key)).sort((p, q) => (order.get(p.key) - order.get(q.key)) || p.start - q.start);
    const byBlock = new Map();
    for (const annot of listed) {
      const el = byKey.get(annot.key);
      if (!byBlock.has(el)) byBlock.set(el, []);
      byBlock.get(el).push(annot);
    }
    for (const [el, group] of byBlock) paintAnnots(el, group);
    // Number what the page shows, in the order it shows it. A mark that could not paint has no number, so the numbers run 1, 2, 3
    // with no gap, and a mark the page cannot draw does not take a number the reader cannot see.
    [...document.querySelectorAll('sup.am-annot-n')].forEach((sup, i) => { sup.textContent = String(i + 1); });
  };

  // The float: one input on the picked words. Enter saves, Escape puts the page back as it was, and an existing mark whose note
  // the reader erased goes with the input. No placeholder: the words under it say what it is about.
  let picked = null;
  let editing = null;
  const float = document.createElement('div');
  float.className = 'am-annot-float';
  float.hidden = true;
  float.setAttribute('role', 'dialog');
  float.setAttribute('aria-label', ui.button);
  const noteIn = document.createElement('input');
  noteIn.type = 'text';
  noteIn.setAttribute('aria-label', ui.hint);
  const hideFloat = () => {
    if (float.hidden) return;
    float.hidden = true;
    picked = null;
    editing = null;
    noteIn.value = '';
    showClear();
  };
  // The float closes without the reader pressing Enter, so a note is saved whenever the words are left behind — a click on the
  // page, a scroll, a new selection — and Escape is the one way out that keeps the page as it was. An empty box on a mark that had
  // a note takes the note off; a mark with nothing in it never started, and a box the reader changed nothing in just goes, so
  // nothing is repainted behind it.
  const commitFloat = () => {
    if (float.hidden) return;
    const note = noteIn.value.trim();
    if (note && note !== (editing?.note ?? '')) return saveAnnot();
    if (editing?.note && !note) return dropAnnot();
    hideFloat();
  };
  const placeFloat = (rect) => {
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
    const w = float.offsetWidth;
    const h = float.offsetHeight;
    let x = rtl ? rect.right - w : rect.left;
    // Below the words first: a float above them covers the line the reader just read.
    let y = rect.bottom + 8;
    if (y + h > window.innerHeight - 8) y = Math.max(8, rect.top - h - 8);
    x = Math.min(Math.max(8, x), window.innerWidth - w - 8);
    float.style.left = `${window.scrollX + x}px`;
    float.style.top = `${window.scrollY + y}px`;
  };
  // What a live selection points at: the one block it covers and its offsets in that block's page text, or null when it covers
  // nothing this page can mark (no selection, two blocks, a formula, only whitespace).
  const pickOf = (range) => {
    const blockOf = (node) => blockAt(node.nodeType === 3 ? node.parentElement : node);
    const el = blockOf(range.startContainer);
    if (!el || el !== blockOf(range.endContainer)) return null;
    const offsets = offsetsOf(el, range);
    if (!offsets) return null;
    if (!blockText(el).slice(offsets[0], offsets[1]).trim()) return null;
    return { el, start: offsets[0], end: offsets[1] };
  };
  // force: a click on a mark opens the float even with the mode off, because the mark is already on the page and the reader may want
  // its note without turning the mode on first.
  const showFloat = (force = false) => {
    const selection = window.getSelection();
    const range = selection && !selection.isCollapsed && selection.rangeCount === 1 ? selection.getRangeAt(0) : null;
    const rect = range?.getBoundingClientRect();
    const next = range && pickOf(range);
    // The float already stands on these very words — a click on a mark, the selection beating again, or the timer of the pick itself.
    // It stays as it is: saving the note and showing it again would read as a flash, and would wipe what the reader is typing.
    if (!float.hidden && picked && next && picked.el === next.el && picked.start === next.start && picked.end === next.end) return placeFloat(rect);
    // The mode is off: only a clicked mark opens the float, never a bare selection. Whatever was open is saved and put away.
    if (btn.getAttribute('aria-pressed') !== 'true' && !force) return commitFloat();
    if (!next) return commitFloat();
    // The note typed on the old pick is saved before the new selection takes the float: moving on is how a reader saves without Enter.
    // A note nobody changed is not saved again, because the repaint behind it would flash for nothing.
    if (!float.hidden && picked && noteIn.value.trim() && noteIn.value.trim() !== (editing?.note ?? '')) saveAnnot(true);
    picked = next;
    // The mark under the selection, if there is one: each mark of this block is asked where it sits on the page now, so a mark whose
    // text moved still matches its own words, and a selection on other words matches nothing (and starts a mark of its own). This is
    // the one place a record is matched to a range, so a click on marked words and a hand selection of the same words agree.
    editing = recordAt(next.el, next.start, next.end);
    noteIn.value = editing?.note ?? '';
    float.hidden = false;
    placeFloat(rect);
  };
  // The text mark of this block that covers exactly [start, end) of the block's page text.
  const recordAt = (el, start, end) => {
    const byKey = indexByKey();
    const text = blockText(el);
    for (const annot of annots.values()) {
      if (byKey.get(annot.key) !== el) continue;
      const place = relocate(text, annot);
      if (place && place[0] === start && place[1] === end) return annot;
    }
    return null;
  };
  const saveAnnot = (keepSelection = false) => {
    if (!picked) return;
    const key = keyMap().get(picked.el);
    if (typeof key !== 'string') return hideFloat();
    const note = noteIn.value.trim();
    // An existing mark whose note the reader erased goes: the input is all the mark says. A new mark may have none — the picked
    // words themselves are it.
    if (editing && !note) return dropAnnot();
    const text = blockText(picked.el);
    const words = text.slice(picked.start, picked.end);
    if (!words.trim()) return hideFloat();
    const record = {
      key,
      start: picked.start,
      end: picked.end,
      quote: words,
      prefix: text.slice(Math.max(0, picked.start - 32), picked.start),
      suffix: text.slice(picked.end, picked.end + 32),
      // A record saved before kinds were dropped keeps its own; a new mark has none.
      kind: editing?.kind ?? '',
      note,
    };
    if (editing) annots.delete(annotId(editing));
    annots.set(annotId(record), record);
    hideFloat();
    save();
    paintAllAnnots();
    if (!keepSelection) window.getSelection()?.removeAllRanges();
  };
  const dropAnnot = () => {
    if (!editing) return;
    annots.delete(annotId(editing));
    hideFloat();
    save();
    paintAllAnnots();
    window.getSelection()?.removeAllRanges();
  };
  // The key hint every note box shows: Enter saves, Escape cancels, and a click on the page saves too.
  const keyHint = () => {
    const row = document.createElement('span');
    row.className = 'am-remark-keys';
    row.setAttribute('aria-hidden', 'true');
    const key = (text) => Object.assign(document.createElement('kbd'), { textContent: text });
    const word = (text) => Object.assign(document.createElement('span'), { textContent: text });
    row.append(key('Enter'), word(ui.save ?? 'Save'), key('Esc'), word(ui.cancel ?? 'Cancel'));
    return row;
  };
  float.append(noteIn, keyHint());
  document.body.append(float);
  // A press inside the float keeps the selection; only the box takes the focus, so a note can be typed.
  float.addEventListener('pointerdown', (e) => { if (e.target !== noteIn) e.preventDefault(); });
  float.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      hideFloat();
      window.getSelection()?.removeAllRanges();
      return;
    }
    if (e.target === noteIn && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      saveAnnot();
    }
  });
  // A click on marked words selects them again and opens the float on that mark, so a note can be changed or dropped without
  // picking the words a second time. It works with the mode on and with it off: the mark is part of the page, and its note should
  // not need the toolbar first. Marked words win over the block click.
  const openWords = (e) => {
    const part = e.target.closest?.('[data-am-annot]');
    if (!part) return;
    const record = annots.get(part.dataset.amAnnot);
    const el = record && indexByKey().get(record.key);
    if (!record || !el) return;
    const place = relocate(blockText(el), record);
    const range = place && rangeOf(el, place);
    if (!range) return;
    e.preventDefault();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    showFloat(true);
  };
  // With the mode off, a click on a block mark's note chip opens the popover on that block: the chip is the mark, and a reader who
  // wants to change or drop the note should not have to find the toolbar button first.
  const openChip = (e) => {
    if (btn.getAttribute('aria-pressed') === 'true') return;
    const chip = e.target.closest?.('.am-mark-note');
    if (!chip) return;
    const el = blockAt(chip);
    // A tree row that folds is a <summary>: a click on its note opens the note, and does not fold it.
    if (el) {
      if (el.localName === 'summary') e.preventDefault();
      open(el);
    }
  };
  document.addEventListener('click', openWords, true);
  // A pick on the words opens the float; typing a note keeps it open, and any other change of the selection reads again. It reads
  // with the mode off too: there it only ever takes the float away (src/runtime/remark.js, showFloat), so a click on the page still
  // puts a note away after a mark was opened by a click on its words.
  let readTimer = null;
  const readSelection = () => {
    if (!float.hidden && float.contains(document.activeElement)) return;
    clearTimeout(readTimer);
    readTimer = setTimeout(() => showFloat(), 120);
  };
  paintAllAnnots();

  // The popover edits one block with a single input. Enter saves; on a marked block whose input was emptied, Enter takes the mark
  // off; Escape closes leaving the page as it was.
  const pop = document.createElement('div');
  pop.className = 'am-remark-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', ui.button);
  document.body.append(pop);
  let opener = null;
  let anchor = null;
  // Saves what the popover holds. The popover closes for any reason but Escape — Enter, a click on the page, a Tab away — and the
  // note is saved by that closing, so the reader never has to press Enter.
  let popSave = null;
  const close = (restoreFocus, cancel = false) => {
    if (pop.hidden) return;
    const commit = popSave;
    popSave = null;
    pop.hidden = true;
    if (!cancel) commit?.();
    if (restoreFocus) (opener?.isConnected && opener !== document.body ? opener : btn).focus();
  };
  const place = () => {
    const rect = anchor.getBoundingClientRect();
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
    const x = rtl ? rect.right - pop.offsetWidth : rect.left;
    // Under the block; a block taller than the window gets the popover at the bottom of the window instead.
    const y = Math.min(rect.bottom + 6, window.innerHeight - pop.offsetHeight - 8);
    pop.style.left = `${window.scrollX + Math.min(Math.max(8, x), window.innerWidth - pop.offsetWidth - 8)}px`;
    pop.style.top = `${window.scrollY + Math.max(8, y)}px`;
  };
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const open = (el) => {
    const key = keyMap().get(el);
    const mark = marks.get(key);
    opener = document.activeElement;
    anchor = el;
    const input = make('input', { type: 'text', value: mark?.note ?? '' });
    input.setAttribute('aria-label', ui.hint);
    // The input is all the mark says: what it holds when the popover closes is saved. An emptied box on a mark that had a note
    // takes the note off; a plain block with nothing typed gets no mark.
    const apply = () => {
      const note = input.value.trim();
      if (note) {
        const saved = { key, kind: mark?.kind ?? '', note };
        marks.set(key, saved);
        save();
        paint(el, saved);
      } else if (mark?.note) {
        marks.delete(key);
        save();
        unpaint(el);
      }
    };
    popSave = apply;
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      close(true);
    });
    // Tab leaves the input and the popover with it, and the note is saved on the way out.
    input.addEventListener('blur', () => {
      if (!pop.hidden) close(false);
    });
    pop.replaceChildren(input, keyHint());
    pop.hidden = false;
    place();
    input.focus({ preventScroll: true });
  };

  // Picking works only while remark mode is on. A click on a marked block edits its mark, on a plain block starts one.
  // The block under the pointer gets an outline: the same blockAt decides what is outlined and what a click picks.
  let hover = null;
  const track = (e) => {
    const el = e.type === 'mouseout' && e.relatedTarget === null ? null : blockAt(e.target);
    if (el === hover) return;
    hover?.classList.remove('am-remark-hover');
    hover = el;
    hover?.classList.add('am-remark-hover');
  };
  const pick = (e) => {
    // A pick on the words is the float's: the block popover waits until the range is gone.
    if (!float.hidden) return;
    if (e.target.closest?.('[data-am-annot]')) return;
    // A drag that ends inside a block also fires a click on that block. The reader was picking words, not the block, so a click that
    // comes right after a selection change inside the block it lands on opens nothing: the float is the only thing that appears.
    if (dragPicked(e.target)) return;
    const el = blockAt(e.target);
    // A tree row that folds is a <summary>: in marking mode the click marks it, and does not fold it.
    if (el) {
      if (el.localName === 'summary') e.preventDefault();
      open(el);
    }
  };
  // A click that follows a drag belongs to that drag, not to the block: the reader was picking words. Two signs say so — the live
  // selection still covers words in this block, or a selection change in this block happened a moment ago (a browser may collapse
  // the selection before it fires the click).
  let lastSelection = null;
  const blockOfNode = (node) => blockAt(node.nodeType === 3 ? node.parentElement : node);
  const markSelection = () => {
    const selection = window.getSelection();
    const range = selection && !selection.isCollapsed && selection.rangeCount === 1 ? selection.getRangeAt(0) : null;
    if (!range) return;
    const el = blockOfNode(range.startContainer);
    if (el) lastSelection = { el, at: Date.now() };
  };
  const dragPicked = (target) => {
    const el = blockAt(target);
    const selection = window.getSelection();
    if (el && selection && !selection.isCollapsed && selection.rangeCount === 1 && blockOfNode(selection.getRangeAt(0).startContainer) === el) return true;
    const recent = lastSelection && Date.now() - lastSelection.at <= 600 ? lastSelection : null;
    lastSelection = null;
    return Boolean(recent) && el === recent.el;
  };
  // The keyboard picks too: while the mode is on, every block takes focus with Tab, and Enter or Space opens its popover. A block
  // that already had a tabindex keeps it; only the ones the mode added lose it again.
  const pickKey = (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.ctrlKey || e.metaKey || e.altKey || !e.target.hasAttribute?.('data-am-pick')) return;
    e.preventDefault();
    open(e.target);
  };
  const focusable = (on) => {
    if (!on && !keys) return; // the mode starts off: a page nobody marked builds no block keys
    for (const el of keyMap().keys()) {
      if (on && !el.hasAttribute('tabindex')) {
        el.tabIndex = 0;
        el.setAttribute('data-am-pick', '');
      } else if (!on && el.hasAttribute('data-am-pick')) {
        el.removeAttribute('tabindex');
        el.removeAttribute('data-am-pick');
      }
    }
  };
  const setMode = (on) => {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    const toggle = on ? 'addEventListener' : 'removeEventListener';
    document.body[toggle]('click', pick);
    document.body[toggle]('mouseover', track);
    document.body[toggle]('mouseout', track);
    document.body[toggle]('keydown', pickKey);
    // A change of the selection reads while the mode is on: the float is the only thing that appears.
    document[toggle]('selectionchange', markSelection);
    focusable(on);
    if (!on) {
      track({ type: 'mouseout', relatedTarget: null });
      commitFloat();
      close(false, true);
    }
  };
  btn.addEventListener('click', () => setMode(btn.getAttribute('aria-pressed') !== 'true'));
  // The selection is watched all the time: with the mode on it opens the float on picked words, and with it off it takes a float away
  // once the reader clicks elsewhere (showFloat saves the note and closes it when the mode is off and no mark was clicked).
  document.addEventListener('selectionchange', readSelection);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(true, true);
  });
  // A click outside the popover closes it and saves what it holds; the same click may then start another mark.
  document.addEventListener('click', (e) => {
    if (!pop.hidden && !pop.contains(e.target)) close(false);
  }, true);
  // After that handler, so a click on a note chip opens the popover instead of being closed by the same click.
  document.addEventListener('click', openChip, true);
  // A fold takes its popups with it (src/runtime/fold.js): the block a popover or a word float stands on can fold into a closed
  // panel, so the note is saved — the way a click elsewhere saves it — and the popup goes. A click on the fold's head closes the
  // popover on its own (the click outside, above); this covers the float and every fold a click does not make (fold all, a print
  // that puts the reader's layout back). The reply script registers its own fold listeners first, and this one also lands before
  // fold.js plans the sheet, so the planned heights are final.
  for (const fold of document.querySelectorAll('details.am-fold')) {
    fold.addEventListener('toggle', () => {
      if (fold.open) return;
      if (!pop.hidden && fold.contains(anchor)) close(false);
      if (!float.hidden && picked && fold.contains(picked.el)) commitFloat();
    });
  }
  // The float is placed against the words, so a scroll or a new width could leave it lying about a line it no longer covers. It
  // goes instead — with what was typed — unless the reader is typing a note: a note under the pointer is worth more than a float in
  // the right place.
  const typing = () => float.contains(document.activeElement) && document.activeElement === noteIn;
  window.addEventListener('scroll', () => { if (!float.hidden && !typing()) commitFloat(); }, { passive: true });
  window.addEventListener('resize', () => { if (!float.hidden && !typing()) commitFloat(); });
  setMode(false);

  // What the Reply button reads: the marked blocks and the marked words that are on the page, in page order. Each entry carries the
  // key of the record it came from (`mark` for a block mark, `annot` for a text mark), so the reply sheet can drop exactly that one.
  const live = () => {
    const out = [];
    for (const [el, key] of keyMap()) {
      const mark = marks.get(key);
      if (mark) out.push({ panel: panelOf(el), quote: quote(blockText(el)), kind: mark.kind, note: mark.note, mark: key });
      // The marked words of this block, in reading order, after the block itself: a mark on the whole block is the outer range.
      const own = [...annots.values()].filter((a) => a.key === key).sort((p, q) => p.start - q.start);
      for (const a of own) out.push({ panel: panelOf(el), quote: quoteAt(a.quote, 0, a.quote.length), kind: a.kind, note: a.note, words: true, annot: annotId(a) });
    }
    return out;
  };
  window.__amRemarkData = () => (marks.size || annots.size ? live() : []);
  // The reply sheet's preview drops one entry by the place it holds in __amRemarkData: the same list, so the same index.
  window.__amRemarkDrop = (index) => {
    const entry = live()[index];
    if (!entry) return false;
    if (entry.annot) annots.delete(entry.annot);
    else marks.delete(entry.mark);
    save();
    paintAllAnnots();
    for (const [el, key] of keyMap()) {
      const mark = marks.get(key);
      if (mark) paint(el, mark);
      else unpaint(el);
    }
    return true;
  };
  // The reply sheet's preview jumps to the entry by the place it holds in __amRemarkData, the same list, so the same index names
  // the same mark. It returns the element the entry is on — the marked block, or the first painted part of the marked words — and
  // nothing when that is gone from the page (a block `am patch` removed, words no longer wrappable). Scroll and focus belong to
  // reply.js, the way they do for the comment boxes it owns; this stays a lookup.
  window.__amRemarkGoto = (index) => {
    const entry = live()[index];
    if (!entry) return null;
    if (!entry.annot) return indexByKey().get(entry.mark) ?? null;
    for (const el of document.querySelectorAll('[data-am-annot]')) if (el.dataset.amAnnot === entry.annot) return el;
    return null;
  };
})();
