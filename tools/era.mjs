// Renders the roadmap dioramas (art/era_<n>.py) and inks their blueprints (art/era_post.py).
//
//   node tools/era.mjs 0 3                 drafts, 400 px, into shots/era/ (look-<n>.png shows both pictures)
//   node tools/era.mjs all --final         1200 px, into public/site/era-<n>.webp and era-<n>-blue.webp
//   options: --size 700  --samples 32  --post (only redo the ink from the last render)
//
// Two Blenders at a time, in the same queue as tools/art.mjs. Pictures are not part of the game build: run by hand.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slot } from './slots.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const final = args.includes('--final');
const size = opt('--size', final ? '1200' : '400');
const samples = opt('--samples', final ? '160' : '24');
let list = args.filter((a, i) => /^\d$/.test(a) && !['--size', '--samples'].includes(args[i - 1]));
if (args[0] === 'all') list = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => existsSync(`${root}/art/era_${n}.py`)).map(String);
if (!list.length) {
  console.error('usage: node tools/era.mjs <0..7 | all> [--final] [--size 400] [--samples 24] [--post]');
  process.exit(2);
}
mkdirSync(`${root}/shots/era/raw`, { recursive: true });

function blender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const base = 'C:/Program Files/Blender Foundation';
  const v = existsSync(base) ? readdirSync(base).filter((d) => existsSync(`${base}/${d}/blender.exe`)).sort().pop() : null;
  return v ? `${base}/${v}/blender.exe` : 'blender';
}
const run = (cmd, a, env = {}) =>
  new Promise((done) => {
    const p = spawn(cmd, a, { cwd: root, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...env } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ code, out }));
  });

let bad = 0;
async function one(n) {
  const t = Date.now();
  if (!args.includes('--post')) {
    const free = await slot('blender', 3);
    const r = await run(blender(), ['-b', '--factory-startup', '--python-use-system-env', '--python-exit-code', '1', '--python', `${root}/art/era_${n}.py`, '--', '--size', size, '--samples', samples], { PYTHONPATH: `${root}/art/lib` });
    free();
    const lines = r.out.split(/\r?\n/);
    for (const l of lines) if (/^NOTE\b/.test(l)) console.log(l);
    const at = lines.findIndex((l) => /^Traceback|^Error:|Error: Python/.test(l));
    if (r.code !== 0 || at >= 0) {
      bad++;
      console.log(`era ${n} FAILED\n` + lines.slice(Math.max(0, at), at + 40).join('\n'));
      return;
    }
  }
  const p = await run('python', ['art/era_post.py', String(n), ...(final ? ['--final'] : [])]);
  console.log(p.out.trim());
  if (p.code) bad++;
  console.log(`era ${n}: ${p.code ? 'FAILED' : 'ok'} in ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
const todo = [...list];
await Promise.all([0, 1].map(async () => {
  while (todo.length) await one(todo.shift());
}));
if (final) await run('python', ['art/era_post.py', 'sheet']);
process.exit(bad ? 1 : 0);
