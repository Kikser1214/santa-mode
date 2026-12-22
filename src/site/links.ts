// ─────────────────────────────────────────────────────────────────────────────
//  CONTRACT ADDRESS AND SOCIAL LINKS — edit by hand.
//  Leave a value as null until it is real. Null shows "Not announced yet" on the site.
//  Never put a guessed or example address here.
// ─────────────────────────────────────────────────────────────────────────────

export interface SiteLinks {
  contractAddress: string | null;
  x: string | null;
  telegram: string | null;
  /** The source code. */
  github: string | null;
}

export const links: SiteLinks = {
  contractAddress: null,
  x: null,
  telegram: null,
  github: 'https://github.com/Kikser1214/santa-mode',
};
