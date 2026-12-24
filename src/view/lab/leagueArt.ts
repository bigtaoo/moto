// G20: the eight groups' badges, each made of what the group is named after: a shield and one thing on it, drawn
// here as code.

/** The shield's colour, its darker side, and what stands on it. */
const BADGE: readonly (readonly [string, string, string])[] = [
  // a box with its tape
  [
    '#d9ab70',
    '#b98549',
    '<path d="M12 18h24v17H12z" fill="#c99a63"/><path d="M12 18l4-6h16l4 6z" fill="#e6c08c"/><path d="M21 12h6v13h-6z" fill="#f5e6c8" stroke-width="1.5"/>',
  ],
  // a roll of tape
  [
    '#d5dade',
    '#a9b1b7',
    '<circle cx="23" cy="24" r="11" fill="#f2c230"/><circle cx="23" cy="24" r="4.5" fill="#fff"/><path d="M27 34h11v-5h-6" fill="#f2c230"/>',
  ],
  // a cube of foam
  [
    '#f7b3cf',
    '#e683ac',
    '<path d="M12 20l12-6 12 6v12l-12 6-12-6z" fill="#6fd0e8"/><path d="M12 20l12 6 12-6M24 26v12" fill="none"/><path d="M17 27v.1M20 32v.1M29 31v.1M32 26v.1M24 19v.1" stroke-width="3" stroke-linecap="round"/>',
  ],
  // a tyre
  [
    '#e0573c',
    '#b53a23',
    '<circle cx="24" cy="25" r="12" fill="#2c2c30" stroke-dasharray="4 2.3" stroke-width="3.5"/><circle cx="24" cy="25" r="5.5" fill="#f4f4f4"/>',
  ],
  // a toy brick
  [
    '#2fc583',
    '#19915a',
    '<path d="M15 14h7v6h-7zM26 14h7v6h-7z" fill="#ffe03a"/><path d="M11 20h26v15H11z" fill="#ffe03a"/><path d="M15 25h18" stroke="#fff" stroke-width="2.5"/>',
  ],
  // a nut
  [
    '#93a7ba',
    '#64788b',
    '<path d="M24 12l11 6.500v13L24 38l-11-6.500v-13z" fill="#d6dee6"/><circle cx="24" cy="25" r="5.5" fill="#ffb03a"/>',
  ],
  // a plate and its four bolts
  [
    '#a59ccc',
    '#6f63a0',
    '<rect x="12" y="13" width="24" height="24" rx="5" fill="#d9d4ef"/><path d="M17 18v.1M31 18v.1M17 32v.1M31 32v.1" stroke-width="4" stroke-linecap="round"/><path d="M27 17l-7 9h8l-7 8" fill="none" stroke="#2bb8a8" stroke-width="3"/>',
  ],
  // a cut stone
  [
    '#7db8f5',
    '#2f6fd0',
    '<path d="M16 14h16l6 8-14 16L10 22z" fill="#d8f7ff"/><path d="M10 22h28M16 14l4 8 4 16 4-16 4-8" fill="none" stroke-width="1.5"/>',
  ],
];

export function badge(g: number): string {
  const [face, side, on] = BADGE[g] ?? BADGE[0];
  return `<svg class="lgbadge" viewBox="0 0 48 52" aria-hidden="true" stroke="#1a1a1a" stroke-width="2" stroke-linejoin="round"><path d="M24 2l20 6v20c0 11-9 18-20 22C13 46 4 39 4 28V8z" fill="${face}" stroke-width="3"/><path d="M24 48.300c10-3.8 18.5-10.3 18.5-20.300V9.200L38 7.800V28c0 9-6 15-14 18.500z" fill="${side}" stroke="none"/>${on}</svg>`;
}

/** The ladder of all eight, with the one stood on. */
export const ladder = (g: number, names: readonly string[]): string =>
  `<ol class="lgladder">${names
    .map((name, i) => `<li${i === g ? ' class="here" aria-current="step"' : ''} title="${name}">${badge(i)}</li>`)
    .join('')}</ol>`;
