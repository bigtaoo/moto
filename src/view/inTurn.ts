// X06: work that one tap sets going and no frame has to wait for as a whole: the parts of a long page, a step to a
// frame. The first is done at once, so that what is asked for is on the screen in the same frame as before.

/** Do `f` when the next frame is on the screen, and not in it: the script of a step is then one task, and laying out and
 *  painting what it changed another. */
export const after = (f: () => void): void => void requestAnimationFrame(() => setTimeout(f));

/** Do `f` in the next task, which is before the next frame if there is time: what a tap does to the save is one task, and
 *  drawing it another. */
export const soon = (f: () => void): void => void setTimeout(f);

/** Call `more` now and then once a frame, until it says there is no more to do, or `on` that nobody wants it any longer:
 *  the promise never comes then. */
export function frames(on: () => boolean, more: () => boolean): Promise<void> {
  return new Promise((done) => {
    const next = (): void => {
      if (!on()) return;
      if (more()) after(next);
      else done();
    };
    if (more()) after(next);
    else done();
  });
}

const latest = new WeakMap<Node, number>();

/** Do `steps` in order, one a frame, for as long as `on` is on the page and nothing newer is done on it. */
export function inTurn(on: Node, steps: readonly (() => void)[]): Promise<void> {
  const turn = (latest.get(on) ?? 0) + 1;
  latest.set(on, turn);
  let i = 0;
  return frames(
    () => on.isConnected && latest.get(on) === turn,
    () => {
      steps[i++]?.();
      return i < steps.length;
    },
  );
}
