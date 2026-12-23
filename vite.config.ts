import { defineConfig, runnerImport, type Plugin } from 'vite';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { links } from './src/site/links.ts';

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

/** The web address in index.html, and the X account in link previews once there is one. Both come from src/site/links.ts. */
const siteAddress = (): Plugin => ({
  name: 'site-address',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => ({
      html: html.replaceAll('{{site}}', links.site),
      tags: links.x && html.includes('twitter:card') ? [{ tag: 'meta', attrs: { name: 'twitter:site', content: '@' + links.x.split('/').pop() }, injectTo: 'head' as const }] : [],
    }),
  },
});

/** Write the website's text into index.html, so it can be read without running a script (Google, AI tools, link readers). */
const readablePage = (): Plugin => ({
  name: 'readable-page',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    async handler(html, ctx) {
      if (!ctx.path.endsWith('/index.html')) return;
      const slot = '<div id="site"></div>';
      if (!html.includes(slot)) throw new Error('index.html: the empty #site box is gone, the text has nowhere to go');
      const { module } = await runnerImport<typeof import('./src/site/page')>(fileURLToPath(new URL('./src/site/page.ts', import.meta.url)));
      return html.replace(slot, () => `<div id="site">${module.renderPage()}</div>`);
    },
  },
});

export default defineConfig({
  plugins: [siteAddress(), readablePage(), zipModels()],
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
