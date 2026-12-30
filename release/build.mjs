import { extendCurrentRelease, deployed, livePins } from './currentRelease.mjs';
// The source for the December 22 Pages deployment does not match Git main.
// Recover only the approved, digest-pinned build. Stop on any source drift.
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { integrate, previous } from './integrate.mjs';
import { verify } from './verify.mjs';

const pins = JSON.parse(await readFile(new URL('./baseline.json', import.meta.url)));
const local = process.argv[2];
if (!local) {
  const inputs = ['src','public','index.html','vite.config.js','package-lock.json'];
  const expected = {
  "index.html": "bea03b5f60626a97f9e222bd3ed5db95dc550e09",
  "package-lock.json": "3d871ea8944721bc48f6bad81f952cfde1b2fac0",
  "public": "8bbb5ee6c07004e372ddd3fd49ee75964c2c9e75",
  "src": "2027a73a3932782def9ef7f893b49fbb51d68b0f",
  "vite.config.js": "00f170765453810079dea609bdd9dbcf78439d3c"
};
  let changed = false;
  for (const path of inputs) {
    const oid = execFileSync('git', ['rev-parse', 'HEAD:' + path], { encoding: 'utf8' }).trim();
    if (expected[path] !== oid) changed = true;
  }
  if (changed) {
    // No silent fallback when a later commit changes application code.
    execFileSync('npm', ['run', 'build:source'], { stdio: 'inherit' });
    process.exit(0);
  }
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--', ...inputs]);
  console.log('Production recovery mode. Using the December 22 baseline, not the incomplete source tree.');
}
async function download(file, base = previous, folder = local) {
  if (folder) return readFile(folder + file);
  for (let retry = 0; ; retry++) {
    try {
      const r = await fetch(base + (file === '/index.html' ? '/' : file), { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw Error(file + ' returned ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (error) {
      if (retry >= 3) throw error;
      await sleep(500 * 2 ** retry);
    }
  }
}
const files = Object.keys(pins);
const original = new Map();
await Promise.all(Array.from({ length: 6 }, async () => {
  while (files.length) {
    const file = files.shift();
    original.set(file, await download(file));
  }
}));
const current = new Map(await Promise.all(Object.keys(livePins).map(async file =>
  [file, await download(file, deployed, process.argv[3] || null)])));
const output = extendCurrentRelease(integrate(original, pins), current);
console.log('Verified modules', verify(file => output.get(file).toString()));
await rm('dist', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
for (const [name, content] of output) await writeFile('dist' + name, content);
console.log('Published build directory from', deployed, 'with', output.size, 'files');
