// A queue across processes, so several agents rendering at once cannot swamp the graphics card.
//   const free = await slot('blender', 3);  ...work...  free();
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = join(tmpdir(), 'santa-mode-slots');
mkdirSync(dir, { recursive: true });
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export async function slot(name, max) {
  for (;;) {
    for (let i = 0; i < max; i++) {
      const f = join(dir, `${name}-${i}`);
      try {
        writeFileSync(f, String(process.pid), { flag: 'wx' });
        const free = () => rmSync(f, { force: true });
        process.on('exit', free);
        return free;
      } catch {
        let pid = 0;
        try {
          pid = Number(readFileSync(f, 'utf8'));
        } catch {
          continue;
        }
        if (pid && !alive(pid)) rmSync(f, { force: true });
      }
    }
    await new Promise((r) => setTimeout(r, 250 + Math.random() * 250));
  }
}
