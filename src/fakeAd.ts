// The stand-in ad for local runs (src/platform.ts `fake`: the Bridge's mock platform in dev builds, or with
// `?fakeads`): a dark screen and a countdown, then the reward. A chunk of its own since S16 (§3.3.113), so
// the first screen does not carry what only a local run ever shows.

export function fakeAd(placement: string, pause: (p: boolean) => void): Promise<boolean> {
  return new Promise((resolve) => {
    pause(true);
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;inset:0;z-index:999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#111d;color:#fff;font:900 22px system-ui;';
    el.innerHTML = `<div>AD · ${placement}</div><div style="font-size:14px;opacity:.7">test ad, not shown on the platform</div>`;
    document.body.appendChild(el);
    setTimeout(() => {
      el.remove();
      pause(false);
      resolve(true);
    }, 1200);
  });
}
