import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENTS, ComponentError } from '../src/components/index.js';
import { niceScale } from '../src/components/limits.js';

const ctx = (args = '') => ({ args, uid: () => 'u1' });
const render = (name, text, args) => COMPONENTS.get(name).render(text, ctx(args));
const throwsAt = (fn, line) =>
  assert.throws(fn, (e) => e instanceof ComponentError && e.line === line);

const STE_TREE = `ASD-STE100 | Simplified Technical English
  Part 1: Writing rules
    \`Section 1\` Words
    \`Section 2\` Noun clusters
  *Part 2: Dictionary
    Approved words | 大写关键词，一词一义
      子项`;

// ── tree ──
test('tree: one root + 2 to 4 children uses org-chart mode (root box + columns + child lists)', () => {
  const html = render('tree', STE_TREE);
  assert.match(html, /am-tree-box am-tree-box--root"[^>]*>ASD-STE100<small>Simplified Technical English<\/small>/);
  assert.match(html, /am-tree-cols" style="--n: 2"/);
  assert.match(html, /<span class="am-tree-tag">Section 1<\/span> Words/);
  assert.match(html, /am-tree-sub">大写关键词，一词一义/);
  assert.match(html, /<li[^>]*><span class="am-tree-label">子项<\/span><\/li>/, 'the third level nests as a sub-list');
});

test('tree: the * prefix highlights a node', () => {
  assert.match(render('tree', STE_TREE), /am-tree-box am-tree-box--hi"[^>]*>Part 2: Dictionary/);
});

test('tree: the list argument or more than 4 children uses plain list mode', () => {
  assert.match(render('tree', STE_TREE, 'list'), /am-tree-root--solo/);
  const wide = `根\n${['a', 'b', 'c', 'd', 'e'].map((x) => `  ${x}`).join('\n')}`;
  const html = render('tree', wide);
  assert.doesNotMatch(html, /am-tree-cols/);
  assert.match(html, /am-tree-list/);
});

test('tree: several roots show side by side without a root box', () => {
  const html = render('tree', '甲\n  a\n乙\n  b');
  assert.match(html, /am-tree-cols am-tree-cols--free" style="--n: 2"/);
  assert.doesNotMatch(html, /am-tree-box--root/);
});

test('tree: a tab indent equals two spaces', () => {
  const html = render('tree', '根\n\t子1\n\t子2');
  assert.match(html, /--n: 2/);
});

test('tree: a long unbroken label or note can wrap after . @ / _ :, and tags, attributes and entities stay intact', () => {
  const html = render('tree', '出口 1 · 216.36.88.169 | 2 个 pro100\n  家宽 2serein7z@163.com | https://a.example.com/very/long_path\n  Tom&Jerry-and-friends.txt\n    short.txt | a.b');
  assert.match(html, /216\.<wbr>36\.<wbr>88\.<wbr>169/, 'an IP breaks after its dots');
  assert.match(html, /2serein7z@<wbr>163\.<wbr>com<\/a>/, 'an email breaks after @ and the dot');
  assert.match(html, /<a href="mailto:2serein7z@163\.com">/, 'the autolink target has no break');
  assert.match(html, /<a href="https:\/\/a\.example\.com\/very\/long_path">/, 'a link target has no break');
  assert.match(html, /https:\/\/<wbr>a\.<wbr>example\.<wbr>com\/<wbr>very\/<wbr>long_<wbr>path/, 'a URL note breaks after its separators');
  assert.match(html, /Tom&amp;Jerry-and-friends\.<wbr>txt/, 'an entity is not split');
  assert.match(html, /<li[^>]*><span class="am-tree-label">short\.txt<\/span><span class="am-tree-sub">a\.b<\/span>/, 'a short word gets no break');
  assert.match(html, /data-key="出口 1 · 216\.36\.88\.169"/, 'the video key keeps the raw label');
  assert.doesNotMatch(html, /<[^>]*<wbr>[^>]*>/, 'no break inside a tag');
  const quoted = render('tree', '根\n  <a href="https://example.com/a>b/long_resource">Download</a>');
  assert.match(quoted, /href="https:\/\/example\.com\/a>b\/long_resource"/, 'a quoted > in an attribute does not end the tag');
});

test('tree: error on empty content', () => {
  throwsAt(() => render('tree', '\n  \n'), 1);
});

const FOLD_TREE = `src/ | repository\n  components/ | renders the tree
    tree.js
    flow.js
  runtime/`;

test('tree list fold: a node with children is a closed <details>, a leaf stays <li>', () => {
  const html = render('tree', FOLD_TREE, 'list fold');
  assert.match(html, /<details class="am-tree-fold" data-key="components\/"[^>]*><summary><span class="am-tree-label">components\/<\/span><span class="am-tree-sub">renders the tree<\/span><\/summary>/, 'the note stays on the folding line');
  assert.doesNotMatch(html, /<details[^>]*\bopen\b/, 'closed by default');
  assert.match(html, /<li data-key="flow.js"[^>]*><span class="am-tree-label">flow.js<\/span><\/li>/, 'a leaf never folds');
});

test('tree fold: the tree carries the expander column class, so a triangle never sits on a connector line', () => {
  assert.match(render('tree', FOLD_TREE, 'fold'), /<div class="am-tree am-tree--dense am-tree--fold"/);
  assert.doesNotMatch(render('tree', FOLD_TREE, 'list'), /am-tree--fold/, 'a tree with no fold keeps every label where it was');
  assert.doesNotMatch(render('tree', FOLD_TREE), /am-tree--fold/, 'a tree with no fold keeps every label where it was');
});

test('tree fold open: every foldable node starts open', () => {
  const html = render('tree', FOLD_TREE, 'fold open');
  assert.equal((html.match(/<details class="am-tree-fold" open/g) || []).length, 1, 'components/ folds; runtime/ is a leaf and the path head never folds');
});

test('tree fold: it implies the list, so an org-chart shape folds too', () => {
  const orgShape = render('tree', STE_TREE, 'fold');
  assert.doesNotMatch(orgShape, /am-tree-cols/, 'fold never draws an org chart');
  assert.match(orgShape, /<details class="am-tree-fold/);
});

test('tree fold: the highlight and the change markers move to the <details> with it', () => {
  const html = render('tree', 'Root\n  *Part 2 | keep\n    + added/\n      a.js', 'fold open');
  assert.match(html, /<details class="am-tree-fold am-tree-hi" open/);
  assert.match(html, /<details class="am-tree-fold" open[^>]*data-delta="added"/);
});

test('tree fold: a video leaves the fold out and says so, because its steps open the tree a line at a time', () => {
  const notes = [];
  const html = COMPONENTS.get('tree').render(FOLD_TREE, { args: 'list fold', uid: () => 'u1', video: true, warn: (w) => notes.push(w.message) });
  assert.doesNotMatch(html, /am-tree-fold/, 'no node folds in a video');
  assert.match(html, /am-tree-list/);
  assert.deepEqual(notes, ['fold is left out in a video: its steps open the tree a line at a time']);
});

test('tree: no fold argument keeps the plain <li> markup', () => {
  const html = render('tree', FOLD_TREE, 'list');
  assert.doesNotMatch(html, /am-tree-fold/);
  assert.match(html, /<li[^>]*><span class="am-tree-label">components\/<\/span><span class="am-tree-sub">renders the tree<\/span><ul>/);
});

// ── tree: a path root ──
// A root that ends in / or \ says where a listing lives; it draws as a path head over a dense list (docs/tree-proto.html V1).
const PATH_TREE = `auto-test-lab/ | the repo root
  .engine/ | the embedded engine
    bin/engine.mjs | the one entry
  work/
    backlog/ | the task cards
  out/ | reports only
  AGENTS.md`;

test('tree: a root whose label ends in / draws a path head over a dense list, not an org chart', () => {
  const html = render('tree', PATH_TREE);
  assert.match(html, /^<div class="am-tree am-tree--dense">/);
  assert.match(html, /<div class="am-tree-path" data-key="auto-test-lab\/" data-step="0">/, 'the head carries the video step, like a root box');
  assert.match(html, /<div class="am-tree-path"[^>]*>auto-test-lab\/<span class="am-tree-sub">the repo root<\/span><\/div>/, 'the note sits inline, on the head line');
  assert.doesNotMatch(html, /am-tree-box--root|am-tree-cols/, 'no card and no columns: this is a listing');
  assert.match(html, /<li data-key="bin\/engine\.mjs"[^>]*><span class="am-tree-label">bin\/<wbr>engine\.<wbr>mjs<\/span><span class="am-tree-sub">the one entry<\/span>/, 'the note is inline on every row too; a long word wraps between its parts');
  assert.match(html, /<li data-key="\.engine\/"[^>]*><span class="am-tree-label">\.engine\/<\/span><span class="am-tree-sub">the embedded engine<\/span><ul>/, 'a row keeps its children as a sub-list');
});

test('tree: a Windows path root (a label ending in a backslash) is a path root too', () => {
  const html = render('tree', 'C:\\work\\\n  src/\n  docs/');
  assert.match(html, /am-tree-path/);
  assert.doesNotMatch(html, /am-tree-box--root|am-tree-cols/);
});

test('tree: fold keeps the path head and folds every node under it, as under a root box', () => {
  const html = render('tree', PATH_TREE, 'fold');
  assert.match(html, /^<div class="am-tree am-tree--dense am-tree--fold">/);
  assert.match(html, /<div class="am-tree-path"[^>]*>auto-test-lab\/<span class="am-tree-sub">the repo root<\/span><\/div>/, 'the head stays: the path does not fold');
  assert.match(html, /<details class="am-tree-fold" data-key="\.engine\/"[^>]*><summary><span class="am-tree-label">\.engine\/<\/span><span class="am-tree-sub">the embedded engine<\/span><\/summary>/, 'a row with children folds, its note on the folding line');
  assert.match(html, /<li data-key="out\/"[^>]*><span class="am-tree-label">out\/<\/span><span class="am-tree-sub">reports only<\/span>/, 'a leaf row stays a plain li');
  assert.doesNotMatch(html, /am-tree-root|am-tree-box--root/, 'no root box: the head is the path');
});

test('tree: the list argument keeps the solo root box for a path root', () => {
  const html = render('tree', PATH_TREE, 'list');
  assert.match(html, /am-tree-root--solo/);
  assert.doesNotMatch(html, /am-tree-path|am-tree--dense/);
});

test('tree: a root that does not end in a separator keeps the org chart for 2 to 4 children', () => {
  const html = render('tree', 'Repo\n  a\n  b');
  assert.match(html, /am-tree-cols" style="--n: 2"/);
  assert.doesNotMatch(html, /am-tree-path|am-tree--dense/);
});

test('tree: change markers mark the path head and its rows', () => {
  const html = render('tree', '+ src/\n  a.js\n  b.js');
  assert.match(html, /^<div class="am-tree am-tree--dense am-view-changes">/);
  assert.match(html, /<div class="am-tree-path" data-key="src\/" data-step="0" data-delta="added">/, 'the head keeps the root marker');
  assert.match(html, /<span class="am-delta-badge am-delta-badge--added" role="img" aria-label="added">\+<\/span>/, 'the badge shows on the head line');
  assert.match(html, /<li data-key="a.js" data-step="1" data-delta="added"/, 'a row inherits the marker, as in a box tree');
});

// ── limits ──
test('niceScale: the axis maximum is rounded up with headroom, at most 7 ticks', () => {
  assert.deepEqual(niceScale(20), { max: 30, step: 5 });
  assert.deepEqual(niceScale(6), { max: 10, step: 2 });
  assert.deepEqual(niceScale(3), { max: 5, step: 1 });
  for (const v of [1, 7, 13, 99, 1234]) {
    const { max, step } = niceScale(v);
    assert.ok(max >= v * 1.2 && max / step <= 7, `v=${v} → ${max}/${step}`);
  }
});

test('limits: value / limit → fill width, limit mark, unit', () => {
  const html = render('limits', '程序性句子 | 13 / 20 | words');
  assert.match(html, /am-lim-fill" style="width: 65%"/);
  assert.match(html, /am-lim-mark" style="left: 100%"/);
  assert.match(html, /am-lim-val">13 \/ max 20 words/);
});

test('limits: a limit alone fills to the limit; the max prefix is supported', () => {
  const html = render('limits', '名词簇 | max 3 | words');
  assert.match(html, /am-lim-fill" style="width: 100%"/);
  assert.match(html, /am-lim-val">max 3 words/);
});

test('limits: with no row over its limit, the scale ends at the limit, so scores out of a maximum use the whole track (#471)', () => {
  const html = render('limits', 'full | 1 / max 1\nhalf | 0.5 / max 1\nzero | 0 / max 1');
  assert.deepEqual([...html.matchAll(/am-lim-fill" style="width: ([\d.]+)%"/g)].map((m) => Number(m[1])), [100, 50, 0]);
  assert.equal([...html.matchAll(/am-lim-mark" style="left: 100%"/g)].length, 3);
  assert.doesNotMatch(html, />2<\/span>/, 'no tick past the limit');
  // A limit that is not a nice number ends at the next nice one.
  assert.match(render('limits', 'x | 6 / 13'), /<span style="left: 100%">15<\/span>/);
});

test('limits: when a row is over its limit, every row keeps headroom so the over part shows', () => {
  const html = render('limits', 'a | 13 / 20\nb | 4 / 3 | | over');
  assert.match(html, /am-lim-fill" style="width: 43.33%"/);
  assert.match(html, /am-lim-mark" style="left: 66.67%"/);
});

test('limits: over the limit is marked red; the fourth column is a note', () => {
  const html = render('limits', '段落句数 | 8 / 6 | 句 | 例外：列表');
  assert.match(html, /am-lim is-over/);
  assert.match(html, /am-lim-note">例外：列表/);
});

test('limits: the scale includes 0 and the limit', () => {
  const html = render('limits', 'x | 20');
  assert.match(html, /<span style="left: 0%">0<\/span>/);
  assert.match(html, /<span style="left: 100%">20<\/span>/);
});

test('limits: 0 / 0 and max 0 render, and the scale step is greater than 0', { timeout: 2000 }, () => {
  assert.deepEqual(niceScale(0), { max: 1, step: 1 });
  assert.equal(niceScale(-3).step > 0, true);
  assert.match(render('limits', 'x | 0 / 0'), /am-lim/);
  assert.match(render('limits', 'y | max 0'), /am-lim-val">max 0/);
  assert.doesNotMatch(render('limits', 'x | 0 / 0'), /NaN|Infinity/);
  // A small decimal limit keeps a positive scale with or without headroom.
  for (const draft of ['x | 0.0004 / 0.0004', 'x | 0.0005 / 0.0004']) assert.doesNotMatch(render('limits', draft), /NaN|Infinity/, draft);
  // Tiny limits: the scale never ends below the limit, and the ticks stay few.
  for (const draft of ['x | 0.0000000005 / 0.0000000005', 'x | 0.000000000000000001', 'x | 0.000000000000000002 / 0.000000000000000001']) {
    const html = render('limits', draft);
    const at = [...html.matchAll(/(?:width|left|right): ([\d.]+)%/g)].map((m) => Number(m[1]));
    assert.ok(at.every((p) => p <= 100), `${draft}: ${at}`);
    assert.ok((html.match(/<span style=/g) ?? []).length <= 12, `${draft}: few ticks`);
  }
  // A peak just past a nice number rounds up, not down.
  assert.equal(niceScale(1000000001, 1).max, 1500000000);
});

test('limits: a non-number or a missing column is an error', () => {
  throwsAt(() => render('limits', 'a | 1 / 2\nb | 很多'), 2);
  throwsAt(() => render('limits', '只有标签'), 1);
});

test('niceScale: an integer limit uses only integer ticks', () => {
  assert.deepEqual(niceScale(1), { max: 2, step: 1 });
  assert.deepEqual(niceScale(2), { max: 3, step: 1 });
});

test('tree: a label that is all inline code keeps the code style', () => {
  assert.match(render('tree', '根\n  `bin/am.js` | 入口\n  `src/`', 'list'), /<span class="am-tree-label"><code>bin\/am.js<\/code><\/span>/);
});
