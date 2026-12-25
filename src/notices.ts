// P11: what the game is made with that is not its own, for the About page (src/view/aboutPage.ts). The texts
// of the licences are in NOTICE at the root of the repository, which the page shows whole.
// src/notices.test.ts holds this list to package.json, to the fonts in src/assets and to index.html.

export interface Notice {
  name: string;
  /** Whose it is, as the licence says. */
  by: string;
  /** The licence, by its SPDX name. */
  licence: string;
  home: string;
  /** Where it comes in: a package, a font file in src/assets, or a script index.html asks for. */
  npm?: string;
  font?: string;
  script?: string;
}

export const NOTICES: Notice[] = [
  { name: 'three.js', by: 'three.js authors', licence: 'MIT', home: 'https://threejs.org', npm: 'three' },
  {
    name: 'Baloo 2',
    by: 'The Baloo 2 Project Authors',
    licence: 'OFL-1.1',
    home: 'https://github.com/EkType/Baloo2',
    font: 'digits-baloo2.woff2',
  },
  {
    name: 'Playgama Bridge',
    by: 'Playgama',
    licence: 'LGPL-3.0-or-later',
    home: 'https://github.com/Playgama/bridge',
    script: 'https://bridge.playgama.com/v2/stable/playgama-bridge.js',
  },
];
