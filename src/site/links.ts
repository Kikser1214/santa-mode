// ─────────────────────────────────────────────────────────────────────────────
//  WEB ADDRESS, CONTRACT ADDRESS AND SOCIAL LINKS — edit by hand.
//  Leave a value as null until it is real. Null shows "Not announced yet" on the site.
//  Never put a guessed or example address here.
// ─────────────────────────────────────────────────────────────────────────────

export interface SiteLinks {
  /** Where the website lives, no slash at the end. Link previews and the search address follow it. New domain: docs/SITE.md. */
  site: string;
  /** The coin's short name, without the $. */
  ticker: string;
  /** The coin's address on Solana. Filling it in shows it on the first screen with a Copy button and the pump.fun link. */
  contractAddress: string | null;
  /** Full address, https://x.com/name. Filling it in puts X at the top, at the bottom and in link previews. */
  x: string | null;
  telegram: string | null;
  /** The source code. */
  github: string | null;
}

/** The coin's page on pump.fun, made from the contract address so the two can never disagree. */
export const pumpFun = (address: string) => `https://pump.fun/coin/${address}`;

export const links: SiteLinks = {
  site: 'https://santamode.fun',
  ticker: 'SMODE',
  contractAddress: 'HhPa9YastQenYotQPnYWfC48TryWHLnChCkziwRhpump',
  x: 'https://x.com/Santamodegame',
  telegram: null,
  github: 'https://github.com/Kikser1214/santa-mode',
};
