// Builds models in Blender from the scripts in art/.
//
//   node tools/art.mjs <script> [args...]     runs art/<script>.py, prints MODEL / PREVIEW lines and errors
//   node tools/art.mjs all                    rebuilds everything (each script that is not in art/lib)
//
// Blender runs without a window and without touching the user's own Blender settings.
// Set BLENDER to another blender.exe if it is not in the usual place.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slot } from './slots.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function blender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const base = 'C:/Program Files/Blender Foundation';
  const v = existsSync(base) ? readdirSync(base).filter((d) => existsSync(`${base}/${d}/blender.exe`)).sort().pop() : null;
  return v ? `${base}/${v}/blender.exe` : 'blender';
}
const [name, ...rest] = process.argv.slice(2);
if (!name) {
  console.error('usage: node tools/art.mjs <script|all> [args]');
  process.exit(2);
}
const list = name === 'all' ? readdirSync(`${root}/art`).filter((f) => f.endsWith('.py')).map((f) => f.slice(0, -3)) : [name.replace(/\.py$/, '')];
let bad = 0;
for (const n of list) {
  const file = `${root}/art/${n}.py`;
  if (!existsSync(file)) {
    console.error('no script ' + file);
    process.exit(2);
  }
  const free = await slot('blender', 3);
  const t = Date.now();
  const r = spawnSync(blender(), ['-b', '--factory-startup', '--python-use-system-env', '--python-exit-code', '1', '--python', file, '--', ...rest], {
    cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PYTHONPATH: `${root}/art/lib`, PYTHONDONTWRITEBYTECODE: '1' },
  });
  free();
  const all = (r.stdout ?? '') + '\n' + (r.stderr ?? '');
  const lines = all.split(/\r?\n/);
  const at = lines.findIndex((l) => /^Traceback|^Error:|Error: Python/.test(l));
  for (const l of lines) if (/^(MODEL|PREVIEW|TEX|NOTE)\b/.test(l)) console.log(l);
  if (r.status !== 0 || at >= 0) {
    bad++;
    console.log(lines.slice(Math.max(0, at), at + 40).join('\n'));
  }
  console.log(`${n}: ${r.status === 0 && at < 0 ? 'ok' : 'FAILED'} in ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
process.exit(bad ? 1 : 0);
