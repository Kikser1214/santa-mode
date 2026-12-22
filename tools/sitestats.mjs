// Counts what has really been built and writes it to src/site/stats.ts for the website.
//   node tools/sitestats.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const files = readdirSync('.', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /^(src|art|tools)\b/.test(f.parentPath.replace(/^\.[\\/]/, '')) && /\.(ts|mjs|py|css)$/.test(f.name))
  .map((f) => `${f.parentPath}/${f.name}`);
const lines = files.reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length, 0);
const models = readdirSync('public/models').filter((f) => f.endsWith('.glb')).length;
const letters = (readFileSync('src/data/letters.ts', 'utf8').match(/^ {2}(nice|naughty|disguised)\('/gm) ?? []).length;
const badges = (readFileSync('src/sim/badges.ts', 'utf8').match(/^ {2}\{ id: '/gm) ?? []).length;
const tests = JSON.parse(execSync('npx vitest list --json', { encoding: 'utf8', maxBuffer: 1e8 })).length;
const out = { codeLines: Math.floor(lines / 1000) * 1000, models, letters, badges, tests };
writeFileSync('src/site/stats.ts', `// Written by \`node tools/sitestats.mjs\`. Do not edit by hand.\nexport const stats = ${JSON.stringify(out)};\n`);
console.log(lines, out);
