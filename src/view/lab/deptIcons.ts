// G09: the departments' icons, drawn by hand like the rest (src/view/icons.ts) but in a table of their own:
// that one is on the first screen, and none of these is. All of them are here from the start, so building a
// department does not touch this file.

import type { DeptId } from '../../lab/core/dept';

const PATHS: Partial<Record<DeptId, string>> = {
  // a drawer cabinet: two drawers with their pulls
  archive: 'M4 2h16v20H4zM6.5 4.5v6h11v-6zM6.5 13v6.5h11V13zM10 6.5h4v2h-4zM10 15h4v2h-4z',
  // a crate with its cross braces
  box: 'M2 5h20v15H2zM4.6 7.5v10h14.8v-10zM5 9l2-1.8L12 11.4l5-4.2L19 9l-5 4 5 3.6-2 1.6-5-3.9-5 3.9-2-1.6 5-3.6z',
  // a spanner
  mods: 'M21.6 6.2a6 6 0 0 1-8 7L6.4 20.6a2.6 2.6 0 0 1-3.8-3.8L10 9.4a6 6 0 0 1 7-8l-3.4 3.4.6 3.6 3.6.6z',
  // a flask, half full
  research:
    'M8 2h8v2.4h-1.4V9l6 10.4c.8 1.4 0 2.6-1.4 2.6H4.8c-1.4 0-2.2-1.2-1.4-2.6L9.4 9V4.4H8zM11.8 4.4v5.2L8.6 15h6.8l-3.2-5.4V4.4z',
  // a pole sign
  sponsor: 'M1.5 3h21v11h-8.8v8h-3.4v-8H1.5zM4 5.5v6h16v-6zM6 7.4h12v2.2H6z',
  // a card with a face and two lines
  licence:
    'M2 4h20v16H2zM4.4 6.4v11.2h15.2V6.4zM8.5 8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 1 1 0-4.4zM5.4 16.4c0-2 1.2-3.2 3.1-3.2s3.1 1.2 3.1 3.2zM13.4 9h4.8v1.9h-4.8zM13.4 13h4.8v1.9h-4.8z',
  // a helmet with its visor open
  gear: 'M12 3C6.4 3 2 7.2 2 12.8V19h9.6l1.6-3H22v-3.2C22 7.2 17.6 3 12 3zM12.4 8.6h6.3c.8 1.2 1.2 2.6 1.2 4.6h-7.5z',
  // two flags, crossed
  rally:
    'M3 2h2.4l1 3.4C8.600 4.200 10.200 6.600 12 5.800 13.800 6.600 15.400 4.200 17.600 5.400L18.600 2H21l-5.200 17.800 1 2.200h-2.500L12 16.400 9.700 22H7.200l1-2.200zM8.200 11.600l1.500 5.200L11 13.800zM15.800 11.600L13 13.800l1.300 3z',
  // two heads and shoulders
  crew: 'M8.500 4a3.800 3.800 0 1 1 0 7.600 3.800 3.800 0 1 1 0-7.600zM1 20c0-4.600 2.800-7 7.500-7s7.500 2.400 7.500 7zM16.500 5a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 1 1 0-6.400zM18 20c0-3-.900-5.300-2.500-6.900 4.700-.600 7.500 1.900 7.500 6.900z',
  // a cup
  trophy:
    'M6 2h12v2h4c0 4.600-1.700 7.400-5 8-.900 1.700-2 2.700-3.600 3v3H17v4H7v-4h3.600v-3C9 14.700 7.900 13.700 7 12c-3.300-.600-5-3.400-5-8h4zM4.400 6.200c.300 1.700.900 2.800 1.900 3.300L6 6.200zM19.600 6.200H18l-.300 3.300c1-.500 1.600-1.600 1.900-3.300z',
  // a stall under its awning
  market:
    'M3 2h18l2 6.500c0 1.600-1.100 2.600-2.600 2.600-1.200 0-2-.600-2.500-1.500-.500.900-1.500 1.500-2.900 1.500-1.300 0-2.300-.600-3-1.500-.700.900-1.700 1.500-3 1.500-1.400 0-2.400-.600-2.900-1.500-.500.900-1.300 1.500-2.500 1.500C2.100 11.100 1 10.100 1 8.500zM3 13h2.500v3h13v-3H21v9h-2.500v-3.500h-13V22H3z',
  // a dumbbell
  train: 'M4 6h4v4.800h8V6h4v3h3v6h-3v3h-4v-4.800H8V18H4v-3H1V9h3z',
  // three storeys and a flag
  tower:
    'M11 1l6 2.200-4 1.800V7h4v5h2v5h2v5H3v-5h2v-5h2V7h4zM9.200 9.200V12h5.600V9.200zM7.200 14.200V17h9.600v-2.800zM10 19.200V22h4v-2.800z',
  // a table: first, second, third
  league: 'M8.500 5h7v17h-7zM1 11h6.300v11H1zM16.700 14H23v8h-6.300zM12 1l1 2 2 .2-1.500 1.300H10.500L9 3.200 11 3z',
  // a notice with a skull on it
  hunt: 'M3 2h18v20H3zM12 4.500c-3.300 0-5.500 2.200-5.500 5.200 0 1.900.900 3.200 2.300 4v2.800h6.400v-2.800c1.400-.800 2.300-2.100 2.300-4 0-3-2.200-5.200-5.500-5.200zM9.700 8.300a1.500 1.500 0 1 1 0 3 1.500 1.500 0 1 1 0-3zM14.300 8.300a1.500 1.500 0 1 1 0 3 1.500 1.500 0 1 1 0-3zM7 18h10v2H7z',
};

/** The icon of department `id`, in the text's colour; empty for one without. */
export const deptIcon = (id: DeptId): string =>
  PATHS[id]
    ? `<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="${PATHS[id]}"/></svg>`
    : '';
