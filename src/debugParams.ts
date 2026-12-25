/** §3.3.209: what the address may ask of the game: `?len=` sets a race's metres, and `?mp=` (with `&relay=`,
 *  `&go=`) opens a multiplayer race. Those are for the dev server and for `?bot` runs. In the published build a
 *  short race paid in full was a line in the address bar away. */
export const debugParams = (params: URLSearchParams, dev: boolean): URLSearchParams =>
  dev || params.has('bot') ? params : new URLSearchParams();

/** §3.3.177: a build served from this machine by its loopback address counts as the dev server: the smoke run
 *  rides a short race there as a player, whose run is kept and ends in a challenge code (a bot's is not,
 *  scripts/smoke/dare.mjs). By number only: `localhost` by name is also where an app wrapper serves a shipped build. */
export const loopback = (host: string): boolean => host === '127.0.0.1' || host === '[::1]';
