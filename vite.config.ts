import { defineConfig } from 'vite';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const page = (name: string) => fileURLToPath(new URL(`./${name}.html`, import.meta.url));

/** Zip the copied models in the output folder (`x.glb` -> `x.glz`); src/models/index.ts unzips them in the browser. */
const zipModels = () => {
  let out = '';
  return {
    name: 'zip-models',
    apply: 'build' as const,
    configResolved: (c: { root: string; build: { outDir: string } }) => void (out = join(resolve(c.root, c.build.outDir), 'models')),
    closeBundle() {
      for (const f of readdirSync(out)) {
        if (!f.endsWith('.glb')) continue;
        writeFileSync(join(out, f.replace(/glb$/, 'glz')), gzipSync(readFileSync(join(out, f)), { level: 9 }));
        rmSync(join(out, f));
      }
    },
  };
};

export default defineConfig({
  plugins: [zipModels()],
  server: { port: 5190, strictPort: true, host: '127.0.0.1' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        index: page('index'), // landing site + roadmap bar
        play: page('play'), // the game
        night: page('night'), // dev: The Night on its own
        showcase: page('showcase'), // dev: asset viewer
      },
    },
  },
});
