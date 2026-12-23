// Helpers that run inside the game page (page.addScriptTag / evaluate). They only use window.__game, never game source.
window.F = {
  /** Take the town over: nobody walks, no rules run, no HUD marks; F.town.s is ours to set, F.cam places the camera. */
  hands(opts = {}) {
    const p = window.__game.town();
    p.s.town.schedule = [];
    if (opts.still !== false) p.step = () => {};
    const kit = p.kit;
    const up = p.update.bind(p);
    p.update = (dt, t) => {
      up(dt, t);
      if (opts.bare !== false) F.bare(p);
    };
    // our camera instead of the game's, early enough that the labels still find their places
    const own = p.camera.bind(p);
    p.camera = (dt) => {
      own(dt);
      if (!F.cam) return;
      F.place(kit.stage.camera, F.cam);
      if (F.cam.focus) p.focus.set(...F.cam.focus);
    };
    if (opts.bare !== false) kit.baba(opts.baba !== false);
    return p;
  },
  /** No Santa, no pads, no arrows, no words. */
  bare(p) {
    if (!F.santa) p.santa.root.visible = false;
    for (const x of p.pads.values()) x.view.root.visible = false;
    p.sellPad.root.visible = p.savePad.root.visible = false;
    for (const a of p.arrows.root) a.visible = false;
    if (p.cash) p.cash.visible = false;
    p.hud.el.style.display = 'none';
  },
  /** at/to are [x, y, z]; fov in degrees; sx, sy shift the picture (fractions of the frame, + moves the town right / down). */
  place(cam, c) {
    const el = window.__film.canvas();
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (c.fov && cam.fov !== c.fov) cam.fov = c.fov;
    if (c.sx || c.sy) cam.setViewOffset(W, H, -(c.sx || 0) * W, -(c.sy || 0) * H, W, H);
    else if (cam.view) cam.clearViewOffset();
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    cam.position.set(...c.at);
    cam.lookAt(...c.to);
    cam.updateMatrixWorld();
  },
  lerp: (a, b, k) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k),
  ease: (k) => ((k = Math.max(0, Math.min(1, k))), k * k * (3 - 2 * k)),
  /** 0 before a, 1 after b, smooth between. */
  ramp: (t, a, b) => F.ease((t - a) / (b - a)),
  /** Things that happen once, at their second: F.cues([[1.2, fn], ...]) gives a function to call with the time. */
  cues(list) {
    const q = [...list].sort((a, b) => a[0] - b[0]);
    return (t) => { while (q.length && q[0][0] <= t) q.shift()[1](t); };
  },
  /** Santa's dog is lovely, but he stands in front of everything. */
  dog(p, on = false) { const d = p.kit.stage.scene.getObjectByName('dog'); if (d) d.visible = on; },
  /** Santa without the red shape that shows through walls. */
  solid(p) { p.santa.root.traverse((o) => { if (o.isMesh && o.material.color?.getHex() === 0xff4a5c && o.material.depthWrite === false) o.visible = false; }); },
  /** A see-through picture standing in the scene, w metres wide, behind whatever is nearer. Built from the classes the scene already uses. */
  async card(p, url, w, h, color = 0xffffff) {
    const im = new Image();
    im.src = url;
    await im.decode();
    let mesh, map, basic;
    p.kit.stage.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.constructor.name) mesh ??= o; for (const m of [o.material].flat()) if (m) { if (m.map?.isTexture && !m.map.isDataTexture && !m.map.isCanvasTexture) map ??= m.map; if (m.isMeshBasicMaterial) basic ??= m; } });
    const Mesh = Object.getPrototypeOf(mesh).constructor;
    let G = mesh.geometry;
    while (Object.getPrototypeOf(Object.getPrototypeOf(G)).isBufferGeometry) G = Object.getPrototypeOf(G);
    let B = Object.getPrototypeOf(mesh.geometry.attributes.position);
    const Attr = (Object.getPrototypeOf(B).isBufferAttribute ? Object.getPrototypeOf(B) : B).constructor;
    const g = new mesh.geometry.constructor();
    for (const k of Object.keys(g.attributes)) g.deleteAttribute(k);
    g.setAttribute('position', new Attr(new Float32Array([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0]), 3));
    g.setAttribute('normal', new Attr(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    g.setAttribute('uv', new Attr(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const tx = new (Object.getPrototypeOf(map).constructor)(im);
    tx.colorSpace = 'srgb';
    tx.needsUpdate = true;
    const m = new basic.constructor({ map: tx, color, transparent: false, alphaTest: 0.5, fog: false, toneMapped: true, side: 2 });
    const c = new Mesh(g, m);
    c.frustumCulled = false;
    p.kit.stage.scene.add(c);
    return c;
  },
  css(text) {
    const el = document.createElement('style');
    el.textContent = text;
    document.head.append(el);
  },
  /** A town with something in it. */
  town(p, o) {
    const s = p.s;
    Object.assign(s.buildings, o.buildings ?? {});
    Object.assign(s.elves, o.elves ?? {});
    for (const k of ['reindeer', 'bags', 'spirit', 'heat', 'morale', 'month', 'strike']) if (k in o) s[k] = o[k];
    Object.assign(s.town, { schedule: [], guide: -1, ...o.town });
    if (p.cash) { p.cash.removeFromParent(); p.cash = null; } // the tutorial's first coins
    p.viewChanged();
  },
  /** The HUD with only the counters left. */
  CLEAN: '.tw-top,.tw-tr,.tw-banner,.tw-keys,.tw-bubble,.tw-edge,.tw-goal,.tw-cal,.tw-label.tip,.tw-label.count{display:none!important}.tw-meter *{transition:none!important}',
  /** Cash, Spirit and Heat at k times their size, one of them ringed. */
  counters(k, which = '') {
    const el = document.querySelector('.tw-tl');
    el.style.transformOrigin = '0 0';
    el.style.transform = `scale(${k})`;
    for (const [n, q] of [['bags', '.tw-bags'], ['spirit', '.tw-meter.spirit'], ['heat', '.tw-meter.heat']]) {
      const e = el.querySelector(q);
      e.style.outline = n === which ? `3px solid ${{ bags: '#ffc53d', spirit: '#7df4ff', heat: '#ff6a3d' }[n]}` : 'none';
      e.style.outlineOffset = '4px';
      e.style.borderRadius = '10px';
    }
  },
  signs(on) { for (const e of document.querySelectorAll('.tw-label.sign')) e.style.visibility = on ? '' : 'hidden'; },
  key: (code, k) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true })),
  GROWN: { workshop: 2, barracks: 2, stable: 2, mailroom: 2, lounge: 2, vault: 1, lab: 1, backroom: 1 },
  FULL: { workshop: 3, barracks: 3, stable: 3, mailroom: 3, lounge: 3, vault: 3, lab: 3, backroom: 3 },
  orbit(target, yaw, pitch, dist) {
    return [target[0] + Math.sin(yaw) * Math.cos(pitch) * dist, target[1] + Math.sin(pitch) * dist, target[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
  },
};
