// §3.3.268: `device_info`, once a session and after the game is up (a lazy chunk): what the player plays on, so that a
// fault on one kind of phone or browser can be told from one everybody has. Kinds and sizes only: no user agent as it
// stands, no model name.

import { track } from './platform';
import { osOf, type Props } from './metrics';

/** The browser and its major version, `safari18`; an app's own web view is `webview` with what it says it is built on. */
export function browserOf(ua: string): string {
  const v = (re: RegExp): string | null => re.exec(ua)?.[1] ?? null;
  const of: [string, RegExp][] = [
    ['edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['opera', /(?:OPR|OPT|OPiOS)\/(\d+)/],
    ['samsung', /SamsungBrowser\/(\d+)/],
    ['yandex', /YaBrowser\/(\d+)/],
    ['firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['google', /GSA\/(\d+)/],
    ['chromeios', /CriOS\/(\d+)/],
    ['webview', /; wv\).*Chrome\/(\d+)/],
    ['chrome', /Chrome\/(\d+)/],
    ['safari', /Version\/(\d+).*Safari/],
    ['webview', /AppleWebKit\/(\d+)/],
  ];
  for (const [name, re] of of) {
    const n = v(re);
    if (n) return name + n;
  }
  return 'other';
}

const media = (q: string): boolean => typeof matchMedia === 'function' && matchMedia(q).matches;

/** Is the page inside another one? A page that may not look is. */
function framed(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

export function deviceInfo(gpu: string): Props {
  const n = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const out: Props = {
    os: osOf(n.userAgent, n.maxTouchPoints || 0),
    browser: browserOf(n.userAgent),
    frame: framed(),
    app: media('(display-mode: standalone)'),
    dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    scr_w: screen.width,
    scr_h: screen.height,
    view_w: innerWidth,
    view_h: innerHeight,
    cores: n.hardwareConcurrency || 0,
    touch_n: n.maxTouchPoints || 0,
    fine: media('(pointer: fine)'),
    calm: media('(prefers-reduced-motion: reduce)'),
    gpu: gpu.slice(0, 90),
  };
  if (n.deviceMemory) out.mem_gb = n.deviceMemory;
  if (n.connection?.effectiveType) out.net = n.connection.effectiveType;
  if (n.connection?.saveData) out.save_data = true;
  return out;
}

export const sayDevice = (gpu: string): void => track('device_info', deviceInfo(gpu));
