/** §3.3.209: what the address may ask of the game: `?len=` sets a race's metres, and `?mp=` (with `&relay=`,
 *  `&go=`) opens a multiplayer race. Those are for the dev server and for `?bot` runs. In the published build a
 *  short race paid in full was a line in the address bar away. */
export const debugParams = (params: URLSearchParams, dev: boolean): URLSearchParams =>
  dev || params.has('bot') ? params : new URLSearchParams();
