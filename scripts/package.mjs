// Build the offline delivery zip: the bundled skill, the update notes, and the agent-facing install sheet.
// Usage: npm run package (writes tmp/dist/answer-me-with-html-<version>-offline.zip)
//
// Why no installer script: the machine that receives this already has an install, made one of several ways (a skill folder
// under ~/.agents/skills or ~/.claude/skills, or a Claude Code plugin). A .cmd that hardcodes one guess damages the others.
// The install sheet is written for the recipient's agent instead: it probes, backs up, upgrades the way that already exists,
// and reports. That is the same idea as INSTALL.md, for a machine that is already installed.
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('..', import.meta.url); // the repository root, as a file URL that ends with /
const version = JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8')).version;
const name = `answer-me-with-html-${version}-offline`;
const stage = new URL(`tmp/dist-stage/${name}/`, ROOT);
const out = new URL(`tmp/dist/${name}.zip`, ROOT);
const SHEET = 'INSTALL-离线升级.md'; // lang-ok: a file name inside the delivered package, which the recipient reads
const NOTES = '更新说明.md'; // lang-ok: same, the update notes are named for the recipient

const notes = new URL(`changelog/${version}.md`, ROOT);
if (!existsSync(notes)) {
  console.error(`✗ changelog/${version}.md is missing: write the release notes first.`);
  process.exit(2);
}

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
mkdirSync(new URL('tmp/dist/', ROOT), { recursive: true });

// The skill directory is the whole product: scripts/am.mjs is one bundled file with no dependency, so a copy of it runs anywhere.
cpSync(new URL('skills/answer-me-with-html/', ROOT), new URL('answer-me-with-html/', stage), { recursive: true });
cpSync(notes, new URL(NOTES, stage));
writeFileSync(new URL(SHEET, stage),
  readFileSync(new URL('scripts/package-install-template.md', ROOT), 'utf8').replaceAll('{{VERSION}}', version));

// The zip holds one top-level folder, so a person who extracts everything still gets a single directory to hand to the agent.
rmSync(out, { force: true });
if (process.platform === 'win32') {
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Compress-Archive -Path '${fileURLToPath(stage)}' -DestinationPath '${fileURLToPath(out)}' -Force`], { stdio: 'inherit' });
} else {
  // bsdtar reads the format from the extension; zip(1) is the fallback when it is not installed.
  try {
    execFileSync('tar', ['-a', '-c', '-f', fileURLToPath(out), '-C', fileURLToPath(stage), '.'], { stdio: 'inherit' });
  } catch {
    execFileSync('zip', ['-r', '-q', fileURLToPath(out), '.'], { cwd: fileURLToPath(stage), stdio: 'inherit' });
  }
}

const kb = Math.round(statSync(out).size / 1024);
console.log(`✓ ${fileURLToPath(out)} (${kb} KB)`);
console.log(`  ${name}/answer-me-with-html/  ← the skill, bundled CLI included`);
console.log(`  ${name}/${SHEET}   ← give this file to the recipient's agent`);
console.log(`  ${name}/${NOTES}`);
console.log('  Next: extract the zip into a clean folder and run "node <dir>/answer-me-with-html/scripts/am.mjs --version".');
