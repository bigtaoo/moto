// S14: the rest of the wardrobe -- more hats, more paints and the back items -- and where each one
// comes from. Lazy: importing this pushes the new things onto src/shop.ts' first-screen lists, once, so
// every rule there (wear, wearState, the prices) covers them. The race (through src/view/rivalsLoad.ts),
// the title's dummy and the garage all wait for it before they draw a look. Old indices never move: a save
// keeps what it owns.
//
// Rarity: common and rare are sold for show money; epic only comes from the weekly tasks (src/weekly.ts);
// legendary only from the book (src/book.ts), an achievement (src/ach2.ts) or a promotion (src/rebirth.ts).
// G04: a few of every rarity come from the dummy's level instead (src/lab/archive/road.ts), and are never sold.

import * as S from './shop';

export type Rarity = 0 | 1 | 2 | 3;
export type Source = 'shop' | 'week' | 'book' | 'ach' | 'reborn' | 'track' | 'level' | 'sponsor' | 'league';
export interface Look {
  k: S.Wardrobe;
  i: number;
}

interface Extra {
  name: string;
  price: number;
  tier: number;
  rare: Rarity;
  src: Source;
}
const sold = (name: string, price: number, tier: number, rare: Rarity): Extra => ({
  name,
  price,
  tier,
  rare,
  src: 'shop',
});
const given = (name: string, rare: Rarity, src: Source): Extra => ({ name, price: 0, tier: S.NOT_SOLD, rare, src });

/** Hats 7..28, in index order. */
const HATS: Extra[] = [
  sold('beanie', 450, 0, 0),
  sold('chef', 800, 0, 0),
  sold('pirate', 1800, 1, 1),
  sold('propeller', 3500, 1, 1),
  sold('wizard', 9000, 2, 1),
  sold('fez', 1300, 0, 0),
  sold('mohawk', 5500, 1, 1),
  given('duck', 2, 'week'),
  given('antlers', 2, 'week'),
  given('jester', 2, 'week'),
  given('plunger', 2, 'week'),
  given('halo', 3, 'book'),
  given('astro', 3, 'ach'),
  given('hardhat', 1, 'level'),
  given('beacon', 2, 'level'),
  given('laurel', 3, 'level'),
  given('tape', 1, 'sponsor'),
  given('dented', 1, 'sponsor'),
  given('brolly', 2, 'sponsor'),
  given('noodles', 2, 'sponsor'),
  given('nut', 2, 'sponsor'),
  given('foam', 3, 'sponsor'),
];
/** Back items 1..7 (0 is none). */
const BACKS: Extra[] = [
  sold('cape', 700, 0, 0),
  sold('flag', 1500, 0, 0),
  sold('guitar', 6000, 1, 1),
  given('balloon', 2, 'week'),
  given('shell', 2, 'week'),
  given('wings', 3, 'book'),
  given('jetpack', 3, 'ach'),
];
/** Paints 10..108: 15..20 are the progress track's, one a period (T11, src/season.ts); 21 and 22 a level's, 23..28
 *  the sponsors', 29..36 the league's, a group each; 37..108 the level's again, from the twenty-fifth on (§3.3.203,
 *  §3.3.212). */
const PAINTS: (S.Paint & { tier: number; rare: Rarity; src: Source })[] = [
  { body: 0x3a6fd8, ride: 0xf2c230, mark: 0xffffff, price: 2400, tier: 0, rare: 0, src: 'shop' },
  { body: 0x101418, ride: 0x39ff88, mark: 0x39ff88, price: 9000, tier: 1, rare: 1, src: 'shop' },
  { body: 0xffd84a, ride: 0x3b2a1a, mark: 0x111111, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'week' },
  { body: 0xb8e1ff, ride: 0xffffff, mark: 0x4aa3ff, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'week' },
  { body: 0x2b0f3a, ride: 0xff8a00, mark: 0xfff3a0, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'book' },
  { body: 0x0f6b5c, ride: 0xff5fa2, mark: 0xfff3a0, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0xf05a28, ride: 0x1b1b3a, mark: 0x7fe3ff, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0xe8e2d0, ride: 0xc0392b, mark: 0x1f3a93, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0x5b2a86, ride: 0xc6ff3a, mark: 0xffffff, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0x1d2b53, ride: 0xffb000, mark: 0xff4d6d, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0x9be564, ride: 0x2e1a47, mark: 0xff8a00, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'track' },
  { body: 0x1f5fbf, ride: 0xeaf2ff, mark: 0xffffff, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'level' },
  { body: 0xff3d00, ride: 0x2a0a5e, mark: 0xffe600, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'level' },
  { body: 0xb9bcc0, ride: 0xf2c14e, mark: 0x2b2b2b, price: 0, tier: S.NOT_SOLD, rare: 1, src: 'sponsor' },
  { body: 0xd7dde3, ride: 0xd7263d, mark: 0x1b1b1b, price: 0, tier: S.NOT_SOLD, rare: 1, src: 'sponsor' },
  { body: 0xf4efe1, ride: 0x2f4858, mark: 0x86bbd8, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'sponsor' },
  { body: 0xf6a63a, ride: 0x9c2f1f, mark: 0xfff1c9, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'sponsor' },
  { body: 0x9a4a22, ride: 0x5b6770, mark: 0xf0b429, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'sponsor' },
  { body: 0xff8fc7, ride: 0x59d2c9, mark: 0xffffff, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'sponsor' },
  { body: 0xc99a63, ride: 0x7a4e28, mark: 0xf5e6c8, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'league' },
  { body: 0xb4babf, ride: 0xf2c230, mark: 0x222222, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'league' },
  { body: 0xf49ac1, ride: 0x6fd0e8, mark: 0xffffff, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'league' },
  { body: 0x2c2c30, ride: 0xd9482b, mark: 0xf4f4f4, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'league' },
  { body: 0x19a866, ride: 0xffe03a, mark: 0xe8392e, price: 0, tier: S.NOT_SOLD, rare: 2, src: 'league' },
  { body: 0x7f93a6, ride: 0x2f3c4a, mark: 0xffb03a, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'league' },
  { body: 0x8f86b8, ride: 0x3a2f5c, mark: 0x7cf0e0, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'league' },
  { body: 0xbff3ff, ride: 0x1f56c4, mark: 0xffffff, price: 0, tier: S.NOT_SOLD, rare: 3, src: 'league' },
];
/** Paints 37..108, all the level's: body, ride and mark in hex and the rarity, a paint a word. Written this way because
 *  the first screen carries them (§3.3.212). */
const LEVEL = `
  fff04d8fe0ffffffff1 b5482f8d8f8cf3e3d31 d3171ef7c52bffffff1 2fc4e8ffffffff5a4e1 5c7f2bd8e08a6b3f1d1
  e3262d2ecc55ffc21a1 4a6896c98b3cf2f2f21 2e8b3dff4f621515151 8a8d8cff7a1affffff1 6a4228f1e6d2c6884a1
  c2185b1a1a1affc1d92 d6f23c2b6b3fffffff2 27453af5f5eeffd34d2 4b1f4fc77fd6ffe08a2 ff9f1c0f5e9cffffff2
  141414f5f5f5e106002 ff8a70fdf6ee1c2b222 3a4353ffe94ab8c8dc2 006d773f2fa34fe3a32 5a0d16e8e8ecff33552
  e8452cb8e04a1010103 d9f3f74a7c9be5383b3 7a1fa2ff6f00ffd54f3 b8642e2f7d6bf3d9b13 0d21372bf0a6b45cff3
  1f9d55ffffffd904293 5f8ea0d7e9ee1b2a333 e6007ef3f3f359c13a3 8c3b1ff3a6b33b1f143 0b0b1435d0ffff5ec73
  0a2a6cd4af37d628283 edededbdbdbd2020203 2a1536ff7b54ffd56b3 f36f212f6b2effefb01 4a55b0e0b070ffffff1
  a8e6c15a2d18ffffff1 e9c9a0ff4a4a3a7d2c1 6d0f2ef7d9a03fa34d1 cfd8e83d5af1ff8a001 f2a0a06e2f33fff5df1
  3b2314ffc857fff8e11 1fbf8f24305effe8a32 ffc4e17a5cffffffff2 7d6b57a5d8c8ff7a002 2747e8ff2f6dffee322
  f7f7e83fa34de8b04a2 9c89ff203a43fff07c2 d94f8a9be15d3a0f282 4c5b5cff2e2ed6ff382 ffb38a46b5d1ffffff2
  0e4d2fc0162cffe9a82 8ad4fff5a62331456a2 a3231a2a2a35f0f0f02 e2d62a6a1b9a1010102 355070eaac8be56b6f2
  b7e000f4f4f4ff2d952 5e3aa835e0c0ffffff2 8a7f4ee4572efff1d02 c9184affd60a0035662 00a5a5f7d6bf9d02082
  d8c3ff222831ff57222 4d908ef94144f9c74f2 ff9fb0d63a5afffbe82 37b5ff101820fee7153 8b000000b4a0ffcf563
  16302bb7ff4aff9b713 ffd6a5b5179e3a0ca33 3d0066ffe60000e5ff3 1f2d2be85d8affba083 c7f9cc22577aff006e3
  b08d2e7a1420fff6d52 708d23ff9ebbfffbe82
`;
for (const p of LEVEL.trim().split(/\s+/)) {
  const [body, ride, mark] = [0, 6, 12].map((at) => Number.parseInt(p.slice(at, at + 6), 16));
  PAINTS.push({ body, ride, mark, price: 0, tier: S.NOT_SOLD, rare: Number(p[18]) as Rarity, src: 'level' });
}
/** The progress track's paints, in the order the periods give them out. */
export const TRACK_PAINTS: readonly number[] = [15, 16, 17, 18, 19, 20];
/** G04: the looks only the dummy's level gives, lowest level first. */
export const LEVEL_HATS: readonly number[] = [20, 21, 22];
export const LEVEL_PAINTS: readonly number[] = [
  21, 37, 70, 71, 38, 72, 39, 73, 40, 74, 41, 75, 42, 76, 43, 44, 77, 45, 78, 46, 79, 47, 80, 48, 22, 49, 50, 51, 52,
  53, 81, 54, 55, 56, 107, 94, 82, 108, 83, 84, 85, 86, 87, 88, 95, 89, 96, 90, 97, 91, 98, 92, 99, 93, 100, 57, 101,
  58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 102, 103, 104, 105, 106,
];
/** G08: the looks only a sponsor's reputation gives, in the sponsors' order (src/lab/sponsor/terms.ts). */
export const SPONSOR_HATS: readonly number[] = [23, 24, 25, 26, 27, 28];
export const SPONSOR_PAINTS: readonly number[] = [23, 24, 25, 26, 27, 28];
/** G20: the paints only a top five in the league gives, a group each from the bottom up (src/lab/league/table.ts). */
export const LEAGUE_PAINTS: readonly number[] = [29, 30, 31, 32, 33, 34, 35, 36];

/** The first screen's lengths: where the new things start. */
export const OLD = { paint: 10, hat: 7, back: 1 } as const;

/** Rarity of the first screen's own things: paint 4-5 and hats 4-6 are the late-season goods. */
const OLD_RARE = { paint: [0, 0, 0, 0, 1, 1, 3, 3, 3, 3], hat: [0, 0, 0, 0, 1, 1, 1], back: [0] } as const;

let done = false;
/** Push the new things onto src/shop.ts' lists (once; a second call does nothing). */
export function extend(): void {
  if (done || S.PAINTS.length > OLD.paint) return;
  done = true;
  for (const p of PAINTS) {
    S.PAINTS.push({ body: p.body, ride: p.ride, mark: p.mark, price: p.price });
    S.PAINT_TIER.push(p.tier);
  }
  for (const h of HATS) {
    S.HATS.push(h.name);
    S.HAT_PRICE.push(h.price);
    S.HAT_TIER.push(h.tier);
  }
  for (const b of BACKS) {
    S.BACKS.push(b.name);
    S.BACK_PRICE.push(b.price);
    S.BACK_TIER.push(b.tier);
  }
}
extend();

const extra = (k: S.Wardrobe, i: number): { rare: Rarity; src: Source } | undefined =>
  i < OLD[k] ? undefined : (k === 'paint' ? PAINTS : k === 'hat' ? HATS : BACKS)[i - OLD[k]];

export function rarity(k: S.Wardrobe, i: number): Rarity {
  return extra(k, i)?.rare ?? OLD_RARE[k][i] ?? 0;
}
export function source(k: S.Wardrobe, i: number): Source {
  const e = extra(k, i);
  if (e) return e.src;
  return k === 'paint' && S.PAINTS[i]?.reborn ? 'reborn' : 'shop';
}
/** How many of kind `k` there are. */
export const count = (k: S.Wardrobe): number => (k === 'paint' ? S.PAINTS : k === 'hat' ? S.HATS : S.BACKS).length;

/** The epic looks, in the order the weeks give them out (src/weekly.ts). */
export const EPIC: readonly Look[] = [
  { k: 'hat', i: 14 },
  { k: 'back', i: 4 },
  { k: 'paint', i: 12 },
  { k: 'hat', i: 15 },
  { k: 'back', i: 5 },
  { k: 'hat', i: 16 },
  { k: 'paint', i: 13 },
  { k: 'hat', i: 17 },
];
/** The legendary looks the book and the achievements give. */
export const HALO: Look = { k: 'hat', i: 18 };
export const ASTRO: Look = { k: 'hat', i: 19 };
export const WINGS: Look = { k: 'back', i: 6 };
export const JETPACK: Look = { k: 'back', i: 7 };
export const BOOK_PAINT: Look = { k: 'paint', i: 14 };

/** Whether the save owns a look. */
export const owns = (save: S.WearSave, l: Look): boolean => save[l.k].owned.includes(l.i);
/** Give a look (kept, not worn); false if it was already owned. */
export function give(save: S.WearSave, l: Look): boolean {
  if (owns(save, l)) return false;
  save[l.k].owned.push(l.i);
  return true;
}
