// There is no DOM in the tests: as much of one as ./patch.ts and ./patchParts.ts ask of it.

export class N {
  childNodes: N[] = [];
  nodeValue: string | null = null;
  at = new Map<string, string>();
  constructor(
    readonly nodeName: string,
    readonly nodeType = 1,
  ) {}
  get attributes(): { name: string; value: string }[] {
    return [...this.at].map(([name, value]) => ({ name, value }));
  }
  getAttribute = (k: string): string | null => this.at.get(k) ?? null;
  hasAttribute = (k: string): boolean => this.at.has(k);
  setAttribute = (k: string, v: string): void => void this.at.set(k, v);
  removeAttribute = (k: string): void => void this.at.delete(k);
  isEqualNode = (n: N): boolean => said(this) === said(n);
  querySelector = (): N | null => find(this);
  appendChild = (n: N): void => void this.childNodes.push(n);
  removeChild = (n: N): void => void this.childNodes.splice(this.childNodes.indexOf(n), 1);
  insertBefore = (n: N, at: N): void => void this.childNodes.splice(this.childNodes.indexOf(at), 0, n);
  replaceChild = (n: N, old: N): void => void this.childNodes.splice(this.childNodes.indexOf(old), 1, n);
}
const text = (s: string): N => Object.assign(new N('#text', 3), { nodeValue: s });
export const el = (name: string, at: Record<string, string>, ...kids: (N | string)[]): N => {
  const n = new N(name);
  for (const [k, v] of Object.entries(at)) n.setAttribute(k, v);
  n.childNodes = kids.map((k) => (typeof k === 'string' ? text(k) : k));
  return n;
};
/** The one question the module asks: a `fresh` or `just` anywhere below. */
const find = (n: N): N | null =>
  n.childNodes.reduce<N | null>(
    (got, k) => got ?? (/\b(fresh|just)\b/.test(k.at.get('class') ?? '') ? k : find(k)),
    null,
  );
export const said = (n: N): string =>
  n.nodeType === 3
    ? (n.nodeValue as string)
    : `<${[n.nodeName, ...n.attributes.map((a) => `${a.name}=${a.value}`).sort()].join(' ')}>${n.childNodes.map(said).join('')}</>`;
