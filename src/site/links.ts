// ─────────────────────────────────────────────────────────────────────────────
//  WEB ADDRESS, CONTRACT ADDRESS AND SOCIAL LINKS — edit by hand.
//  Leave a value as null until it is real. Null shows "Not announced yet" on the site.
//  Never put a guessed or example address here.
// ─────────────────────────────────────────────────────────────────────────────

export interface SiteLinks {
  /** Where the website lives, no slash at the end. Link previews and the search address follow it. New domain: docs/SITE.md. */
  site: string;
  contractAddress: string | null;
  /** Full address, https://x.com/name. Filling it in puts X at the top, at the bottom and in link previews. */
  x: string | null;
  telegram: string | null;
  /** The source code. */
  github: string | null;
}

export const links: SiteLinks = {
  site: 'https://santamode.fun',
  contractAddress: null,
  x: 'https://x.com/Santamodegame',
  telegram: null,
  github: 'https://github.com/Kikser1214/santa-mode',
};
