// Icons drawn in code, as plain text. No browser and no stylesheet needed: the website's build uses them too (src/site/page.ts).

export const INK = '#0a1026';
const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

/** 64x64 icons with a thick outline. */
const ART = {
  gift: `<g ${O}><rect x="10" y="29" width="44" height="28" rx="4" fill="#e0283d"/><rect x="26" y="29" width="12" height="28" fill="#f6c35a"/><rect x="6" y="18" width="52" height="13" rx="4" fill="#ff4a5c"/><rect x="26" y="18" width="12" height="13" fill="#ffd97a"/><path d="M32 18C22 18 14 14 17 8c3-5 12-1 15 10zM32 18c10 0 18-4 15-10-3-5-12-1-15 10z" fill="#f6c35a"/></g>`,
  coal: `<g ${O}><path d="M12 40l6-17 14-9 15 5 8 16-5 15-16 6-16-4z" fill="#39425f"/><path d="M18 23l12 9 17-13M30 32l-2 21M30 32l25 3" fill="none"/></g><path d="M22 24l9-6 8 3-9 7z" fill="#6d7a9e"/><circle cx="22" cy="43" r="3" fill="#ff8a3d"/><circle cx="42" cy="45" r="3.4" fill="#ffb14d"/>`,
  skip: `<g ${O}><path d="M15 21h34l-4 35H19z" fill="#8fa3c8"/><rect x="10" y="13" width="44" height="9" rx="4" fill="#b9c8e4"/><path d="M26 13c0-6 12-6 12 0" fill="none"/><path d="M26 29l1 20M38 29l-1 20" fill="none"/></g>`,
  nose: `<g ${O}><path d="M32 7c-3 15-18 24-18 36 0 9 9 11 14 7 2 3 6 3 8 0 5 4 14 2 14-7C50 31 35 22 32 7z" fill="#ffb08a"/></g><ellipse cx="25" cy="44" rx="4" ry="2.8" fill="${INK}"/><ellipse cx="39" cy="44" rx="4" ry="2.8" fill="${INK}"/><path d="M29 20c-2 6-6 10-8 15" stroke="#ffe0cf" stroke-width="3.4" stroke-linecap="round" fill="none"/>`,
  letter: `<g ${O}><rect x="6" y="14" width="52" height="37" rx="5" fill="#f7eed9"/><path d="M8 17l24 19 24-19" fill="none"/></g><circle cx="32" cy="38" r="6" fill="#e0283d" stroke="${INK}" stroke-width="2.6"/>`,
  sleigh: `<g ${O}><path d="M9 24c-3 14 3 22 13 22h24c8 0 12-8 12-24l-7-1c-1 8-4 11-10 11H25c-6 0-7-4-7-9 0-6-8-6-9 1z" fill="#e0283d"/></g><path d="M7 55h42c6 0 9-3 9-7M20 46v8M42 46v8" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M7 55h42c6 0 9-3 9-7M20 46v8M42 46v8" fill="none" stroke="#f6c35a" stroke-width="3.4" stroke-linecap="round"/>`,
  bags: `<g ${O}><path d="M24 19h16c11 8 16 18 16 27 0 8-6 12-13 12H21C14 58 8 54 8 46c0-9 5-19 16-27z" fill="#f6c35a"/><path d="M23 7h18l-5 11h-8z" fill="#ffd97a"/><path d="M22 19h20" /></g><text x="32" y="50" text-anchor="middle" font-size="27" font-weight="900" fill="${INK}" font-family="Arial Black,Arial">$</text>`,
  spirit: `<path d="M32 5l8 18 20 2-15 13 4 20-17-10-17 10 4-20L4 25l20-2z" fill="#5fe9f7" ${O}/><path d="M31 15l-5 11-11 2" fill="none" stroke="#e6fdff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  heat: `<path d="M34 4c2 12 16 18 16 34 0 12-8 21-18 21S13 51 13 39c0-9 5-14 9-19 1 5 3 9 7 10-2-11 0-19 5-26z" fill="#ff5a3d" ${O}/><path d="M33 31c1 6 8 9 8 16 0 5-4 9-9 9s-9-4-9-9c0-5 3-7 5-10 1 2 2 4 4 4-1-4-1-7 1-10z" fill="#ffd05a"/>`,
  house: `<g ${O}><path d="M43 12h8v12h-8z" fill="#b5485a"/><path d="M12 30h40v27H12z" fill="#3d5aa8"/><path d="M5 33L32 9l27 24-5 4-22-19-22 19z" fill="#f4f8ff"/><rect x="18" y="38" width="12" height="10" fill="#ffd05a"/><path d="M37 57V40h10v17z" fill="#e0283d"/></g>`,
  sun: `<g ${O}><path d="M13 44a19 19 0 0 1 38 0z" fill="#ffc53d"/><path d="M4 45h56M12 54h40" fill="none"/><path d="M32 8v9M9 20l7 6M55 20l-7 6" stroke-width="4" fill="none" stroke="#f2b441"/></g>`,
  ufo: `<g ${O}><path d="M19 29a13 13 0 0 1 26 0z" fill="#b9f7ff"/><ellipse cx="32" cy="34" rx="28" ry="10" fill="#7dff5a"/></g><circle cx="16" cy="35" r="2.6" fill="${INK}"/><circle cx="32" cy="38" r="2.6" fill="${INK}"/><circle cx="48" cy="35" r="2.6" fill="${INK}"/><path d="M24 48l-4 9M32 49v10M40 48l4 9" stroke="#7dff5a" stroke-width="3.4" stroke-linecap="round"/>`,
  cannon: `<g ${O}><path d="M12 34L42 13l9 13-30 21z" fill="#6d7a9e"/><circle cx="20" cy="47" r="11" fill="#b5485a"/><circle cx="20" cy="47" r="3" fill="${INK}"/><circle cx="54" cy="12" r="7" fill="#f4f8ff"/></g>`,
  drone: `<g ${O}><path d="M23 29L10 56h44L41 29z" fill="#ffe28a" stroke="none" opacity=".75"/><path d="M12 17h40" stroke-width="5"/><rect x="21" y="14" width="22" height="15" rx="6" fill="#46527a"/><ellipse cx="12" cy="13" rx="9" ry="3.4" fill="#b9c8e4"/><ellipse cx="52" cy="13" rx="9" ry="3.4" fill="#b9c8e4"/></g><circle cx="32" cy="22" r="3.6" fill="#ff4d5a"/>`,
  trophy: `<g ${O}><path d="M17 9h30v14c0 11-6 18-15 18S17 34 17 23z" fill="#f6c35a"/><path d="M17 14H7c0 11 4 16 12 17M47 14h10c0 11-4 16-12 17" fill="none"/><path d="M28 41h8v8h-8zM19 49h26v8H19z" fill="#d99a2b"/></g>`,
  gear: `<path d="M27 6h10l2 8 5 2 7-4 7 7-4 7 2 5 8 2v10l-8 2-2 5 4 7-7 7-7-4-5 2-2 8H27l-2-8-5-2-7 4-7-7 4-7-2-5-8-2V33l8-2 2-5-4-7 7-7 7 4 5-2z" transform="translate(4 1) scale(.87)" fill="#b9c8e4" ${O}/><circle cx="32" cy="33" r="8" fill="#26335f" ${O}/>`,
  undo: `<path d="M24 12L10 25l14 13M11 25h25c10 0 17 6 17 15s-7 14-17 14h-9" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  menu: `<path d="M13 18h38M13 32h38M13 46h38" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`,
  pause: `<path d="M22 14v36M42 14v36" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>`,
  help: `<path d="M20 23c0-8 5-13 12-13s13 5 13 12c0 9-12 10-12 19" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="33" cy="54" r="5.6" fill="currentColor"/>`,
  close: `<path d="M16 16l32 32M48 16L16 48" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>`,
  angel: `<ellipse cx="32" cy="9" rx="14" ry="4.6" fill="none" stroke="#d99a2b" stroke-width="4"/><circle cx="32" cy="36" r="20" fill="#ffd3b0" ${O}/><path d="M22 34q3-4 6 0M36 34q3-4 6 0M24 44q8 7 16 0" fill="none" ${O}/><circle cx="19" cy="42" r="3" fill="#ff9d9d"/><circle cx="45" cy="42" r="3" fill="#ff9d9d"/>`,
  devil: `<g ${O}><path d="M15 26C8 20 8 10 11 5c3 6 8 9 14 11zM49 26c7-6 7-16 4-21-3 6-8 9-14 11z" fill="#ffd05a"/><circle cx="32" cy="36" r="20" fill="#ff5a6b"/><path d="M20 29l9 5M44 29l-9 5M23 45q9 7 18-2" fill="none"/></g><circle cx="26" cy="37" r="2.6" fill="${INK}"/><circle cx="38" cy="37" r="2.6" fill="${INK}"/>`,
} as const;

export type ArtName = keyof typeof ART;

/** The drawing on its own. */
export const artSvg = (name: ArtName) => `<svg viewBox="0 0 64 64">${ART[name]}</svg>`;

/** The drawing in its box, the way art() in simple.ts makes it. */
export const artHtml = (name: ArtName) => `<span class="sx-i" aria-hidden="true">${artSvg(name)}</span>`;

/** Santa's hat, for the wordmark. */
export const HAT = `<svg viewBox="0 0 120 96" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="M18 74C22 34 46 8 80 12c16 2 24 14 22 34L88 42c-2-8-8-10-12-6 8 12 12 26 12 40z" fill="#e0283d"/><rect x="8" y="68" width="90" height="22" rx="11" fill="#fff"/><circle cx="99" cy="52" r="12" fill="#fff"/></g><path d="M30 60c4-20 16-34 34-38" fill="none" stroke="#ff7a88" stroke-width="6" stroke-linecap="round"/></svg>`;
