// For the tests of the pages that come up by themselves (X03): the head of a page, and the cash that stands in it.

export class GHead {
  private readonly cash: { innerHTML: string }[] = [];

  querySelector(sel: string): unknown {
    return sel === '.labcash' ? (this.cash[0] ?? null) : null;
  }
  append(e: { innerHTML: string }): void {
    this.cash.push(e);
  }
  /** What stands there: one sum, if all is well. */
  get says(): string {
    return this.cash.map((c) => c.innerHTML.replace(/<[^>]*>/g, '')).join(' and ');
  }
}
/** For a stubbed document. */
export const createElement = (): object => ({ className: '', innerHTML: '' });
