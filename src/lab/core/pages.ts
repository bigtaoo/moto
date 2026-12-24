// §3.3.209: the lab's pages as the telemetry sees them: the player's screen while they are up, and time that is
// not the results screen's. The funnel hears of them through `over` (src/funnel.ts) once there is a page.
import { over } from '../../funnel';

const pages: { name: string; up: () => boolean }[] = [];
let last = 0;

/** The page on top; polled every frame (src/telemetry.ts `frame`), which is what adds up `over.ms`. */
function top(): string | undefined {
  const t = performance.now();
  while (pages.length && !pages[pages.length - 1].up()) pages.pop();
  if (pages.length) over.ms += t - last;
  last = t;
  return pages[pages.length - 1]?.name;
}

/**
 * A page is laid over the screen, and is the player's screen for as long as `up` says so: it is taken out of the
 * DOM by its Back, the backdrop or a race start, and none of them comes by here.
 */
export function setPage(name: string, up: () => boolean): void {
  over.name = top;
  top();
  pages.push({ name, up });
}
