// The smoke test's runs, in order, by name (scripts/smoke.mjs says what each is). Firefox goes through the same ones
// (scripts/firefox/check.mjs, F01).

import { veteran } from './veteran.mjs';
import { screens, store } from './screens.mjs';
import { shop } from './shop.mjs';
import { blocked, fresh, portrait } from './edges.mjs';
import { saveFail } from './saveFail.mjs';
import { offline, online } from './online.mjs';
import { event } from './event.mjs';
import { dare } from './dare.mjs';
import { news } from './news.mjs';
import { back } from './back.mjs';

export const RUNS = {
  veteran,
  screens,
  store,
  shop,
  fresh,
  portrait,
  event,
  blocked,
  saveFail,
  offline,
  online,
  dare,
  news,
  back,
};
