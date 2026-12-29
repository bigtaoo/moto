import { expect, it } from 'vitest';
import { browserOf } from './deviceInfo';
import { osOf } from './metrics';

const K = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
it.each([
  [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) ${K} Version/17.5 Mobile/15E148 Safari/604.1`,
    5,
    'ios17.5',
    'safari17',
  ],
  // iOS 26 freezes the system's version in the user agent; the browser's own is the real one
  [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) ${K} Version/26.0 Mobile/15E148 Safari/604.1`,
    5,
    'ios26.0',
    'safari26',
  ],
  // an iPad says it is a Mac, and only its touch points give it away
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${K} Version/18.2 Safari/605.1.15`, 5, 'ios18.2', 'safari18'],
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${K} Version/18.2 Safari/605.1.15`, 0, 'mac18.2', 'safari18'],
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${K}`, 5, 'ios', 'webview605'],
  [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) ${K} CriOS/120.0.1 Mobile/15E148 Safari/604.1`,
    5,
    'ios16.7',
    'chromeios120',
  ],
  [
    'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    5,
    'android14',
    'chrome131',
  ],
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0',
    0,
    'win10',
    'edge131',
  ],
  ['Mozilla/5.0 (Windows NT 6.1; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0', 0, 'win6.1', 'firefox115'],
])('%s', (ua, touch, os, browser) => {
  expect([osOf(ua, touch), browserOf(ua)]).toEqual([os, browser]);
});
