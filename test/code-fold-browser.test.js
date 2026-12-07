// Browser seam for foldable code blocks: the markup is a native <details> (src/code.js), so this file checks the three things
// only a browser can show — a click on the header opens and closes the block, Copy inside the header copies without folding it,
// and print opens every closed block (src/runtime/code-fold.js). Slow and needs Chrome, so it runs only with AM_E2E=1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser code fold tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DRAFT = `---
title: Code fold check
lang: en
---
## A Closed by default
\`\`\`ts fold title="a sketch"
const first = 1;
const second = 2;
\`\`\`

## B Open by default
\`\`\`ts fold open title="open sketch"
const third = 3;
\`\`\`

## C Folded with no setting
\`\`\`ts title="plain sketch"
const fourth = 4;
\`\`\`
`;

let tmp;
let chrome;
let cdp;
let session;
let file;

const page = (method, params) => cdp.send(method, params, session);
const evaluate = async (expression) => {
  const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page script error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const open = async () => {
  const loaded = cdp.once('Page.loadEventFired');
  await page('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  await evaluate('document.fonts.ready.then(() => true)');
  await new Promise((r) => setTimeout(r, 200));
};

before(async () => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-codefold-'));
  const draft = join(tmp, 'fold.md');
  file = join(tmp, 'fold.html');
  writeFileSync(draft, DRAFT);
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', draft, '-o', file, '--no-open'], {
    stdio: 'ignore', env: { ...process.env, AM_HOME: join(tmp, 'home'), AM_NO_UPDATE_CHECK: '1' },
  });
  chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--force-device-scale-factor=1', '--window-size=1440,900', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  cdp = await connect(await devtoolsUrl(chrome));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await page('Page.enable');
});

after(async () => {
  cdp?.close();
  if (chrome) {
    await new Promise((r) => {
      if (chrome.exitCode !== null) return r();
      const timer = setTimeout(r, 3000);
      chrome.once('exit', () => { clearTimeout(timer); r(); });
      chrome.kill();
    });
  }
  try {
    if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (e) {
    // Chrome helper processes can still write to the profile after the main process exits (#74).
    console.warn(`Could not remove ${tmp}: ${e.message}`);
  }
});

test('code fold: a header click opens and closes the block, with no script of ours', { skip: SKIP, timeout: 60000 }, async () => {
  await open();
  const blocks = await evaluate(`JSON.stringify([...document.querySelectorAll('.am-code-fold')].map((d) => ({
    native: d instanceof HTMLDetailsElement,
    open: d.open,
    title: d.querySelector('.am-code-title')?.textContent.trim() ?? '',
  })))`).then(JSON.parse);
  assert.deepEqual(blocks, [
    { native: true, open: false, title: 'a sketch' },
    { native: true, open: true, title: 'open sketch' },
    { native: true, open: true, title: 'plain sketch' },
  ], 'fold starts closed; fold open and no setting start open');
  await evaluate(`document.querySelector('.am-code-fold > summary').click()`);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), true, 'the header opened the block');
  await evaluate(`document.querySelector('.am-code-fold > summary').click()`);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), false, 'a second header click closed it');
});

test('code fold: Copy in the header copies without folding the block', { skip: SKIP, timeout: 60000 }, async () => {
  await open();
  // A file:// page has an opaque origin, so Chrome cannot grant clipboard permissions to it; the copy itself is covered by
  // the page runtime. What a browser alone can show is that a click on the button inside the <summary> never folds the block.
  await evaluate(`document.querySelector('.am-code-fold .am-code-copy').click()`);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), false, 'the block stayed closed');
  assert.match(await evaluate(`document.querySelector('.am-code-fold .am-code-copy').textContent`), /Copied/, 'the copy button responded');
});

test('code fold: printing opens every closed block, then puts the reader\'s fold back', { skip: SKIP, timeout: 60000 }, async () => {
  await open();
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), false);
  // Emulate print media: that is what beforeprint/afterprint fire for in a headless browser (src/runtime/tree-fold.js).
  await page('Emulation.setEmulatedMedia', { media: 'print' });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), true, 'the code is on paper');
  assert.equal(await evaluate(`[...document.querySelectorAll('.am-code-fold')].every((d) => d.open)`), true);
  await page('Emulation.setEmulatedMedia', { media: '' });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await evaluate(`document.querySelector('.am-code-fold').open`), false, 'the reader\'s own fold came back');
});
