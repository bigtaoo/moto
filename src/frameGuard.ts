// The frame loop's guard (S01). A frame that throws used to throw again the next frame, sixty times a second,
// behind a frozen picture. Now a throw is caught and told once a streak; the loop goes on, since one bad
// frame (a race of timers, a texture not up yet) usually does not mean the next is bad too. After LIMIT
// frames in a row that threw, the loop stops and the crash screen asks the player to reload.

/** Frames in a row that threw before the game gives up: half a second at 60 fps. */
export const CRASH_FRAMES = 30;

/** X06, both put here by src/view/drawn.ts once there has been a page: `skip` says at the head of a frame that it is not
 *  the scene's, and `drawn` is told of what is drawn from outside the view (src/lab/core/around.ts). */
export const turns: { skip?: () => boolean; drawn?: () => void } = {};

export interface FrameGuard {
  /** Throws caught so far in the current streak. */
  readonly streak: number;
  readonly stopped: boolean;
}

/**
 * A rAF callback that runs `step` each frame and schedules the next. `onThrow` hears the first throw of each
 * streak, `onCrash` the last one, when the loop stops.
 */
export function guardFrames(
  step: (now: number) => void,
  on: { onThrow: (e: unknown) => void; onCrash: (e: unknown, frames: number) => void },
  raf: (cb: (now: number) => void) => unknown = requestAnimationFrame,
  limit = CRASH_FRAMES,
): { frame: (now: number) => void; state: FrameGuard } {
  const state = { streak: 0, stopped: false };
  const frame = (now: number): void => {
    if (state.stopped) return;
    raf(frame);
    try {
      if (!turns.skip?.()) step(now);
      state.streak = 0;
    } catch (e) {
      if (state.streak++ === 0) {
        console.error(e);
        on.onThrow(e);
      }
      if (state.streak >= limit) {
        state.stopped = true;
        on.onCrash(e, state.streak);
      }
    }
  };
  return { frame, state };
}
