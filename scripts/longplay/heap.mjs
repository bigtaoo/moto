// §3.3.267: what the JS heap is made of, by kind, so that two moments of one page can be laid beside each other. A page's
// heap also holds what the browser compiled of the scripts, which goes up for as long as something is run for the first time
// or often enough to be compiled again, and that is not the game's.

/** How many of everything there are and what they weigh: `kind name` → [count, bytes]. */
export async function heap(b) {
  let text = '';
  const take = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'HeapProfiler.addHeapSnapshotChunk') text += m.params.chunk;
  };
  b.ws.addEventListener('message', take);
  await b.cdp('HeapProfiler.collectGarbage');
  await b.cdp('HeapProfiler.collectGarbage');
  await b.cdp('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  b.ws.removeEventListener('message', take);
  const { snapshot, nodes, strings } = JSON.parse(text);
  const { node_fields: f, node_types: t } = snapshot.meta;
  const [type, name, size] = ['type', 'name', 'self_size'].map((k) => f.indexOf(k));
  const all = new Map();
  for (let i = 0; i < nodes.length; i += f.length) {
    const kind = t[type][nodes[i + type]];
    // a string's name is what it says: together, or every one is a line of its own
    const key = /string|number/.test(kind) ? kind : `${kind} ${strings[nodes[i + name]].slice(0, 90)}`;
    const was = all.get(key);
    if (was) {
      was[0]++;
      was[1] += nodes[i + size];
    } else all.set(key, [1, nodes[i + size]]);
  }
  return all;
}

const kindOf = (key) => key.replace(/^(concatenated string|sliced string|object shape|\S+).*$/, '$1');

/** The heap in three: the game's own things, what the browser holds for them (the page's parts, the bytes of the typed
 *  arrays), and the code it compiled with what it keeps to run it. */
export function sides(all) {
  const kb = { ownKB: 0, nativeKB: 0, codeKB: 0 };
  let things = 0;
  for (const [key, [n, size]] of all) {
    const kind = kindOf(key);
    const code = /^(code|hidden|object shape)$/.test(kind) || key === 'native system / WeakArrayList';
    kb[code ? 'codeKB' : kind === 'native' ? 'nativeKB' : 'ownKB'] += size / 1024;
    if (/^(object|closure|array)$/.test(kind)) things += n;
  }
  for (const k of Object.keys(kb)) kb[k] = Math.round(kb[k]);
  return { ...kb, things };
}

/** What there is more of in `z` than in `a`: first by kind, then the `top` heaviest lines. */
export function heavier(a, z, top = 30) {
  const kinds = new Map();
  const rows = [];
  for (const key of new Set([...a.keys(), ...z.keys()])) {
    const [n0, s0] = a.get(key) ?? [0, 0];
    const [n1, s1] = z.get(key) ?? [0, 0];
    const kind = kindOf(key);
    const k = kinds.get(kind) ?? [0, 0];
    kinds.set(kind, [k[0] + n1 - n0, k[1] + s1 - s0]);
    if (s1 !== s0) rows.push([key, n1 - n0, s1 - s0]);
  }
  const by = (x, y) => Math.abs(y[2]) - Math.abs(x[2]);
  return { kinds: [...kinds].map(([k, v]) => [k, ...v]).sort(by), rows: rows.sort(by).slice(0, top) };
}
