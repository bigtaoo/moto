// P11: what the build is told in private, out of the environment or a `.env.local` that git does not keep:
//   LEGAL_EMAIL   the address the About page writes to
// Not told, the game has no such line. The value is never printed here, only the name of the variable.
import { loadEnv, type Plugin } from 'vite';
import type { Legal } from '../src/legal.ts';

/** An address that can stand in a page and in a link as it is. */
const MAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

export type Env = Record<string, string | undefined>;

/** What the game is told (`__LEGAL__`). */
export function legalFacts(env: Env): Legal {
  const mail = env.LEGAL_EMAIL?.trim() ?? '';
  return { mail: MAIL.test(mail) ? mail : null };
}

export function legalPages(): Plugin {
  return {
    name: 'legal-pages',
    config(user, { mode }) {
      // the tests run without it, whatever this machine is set up with
      const env = process.env.VITEST ? {} : loadEnv(mode, user.root ?? process.cwd(), 'LEGAL_');
      return { define: { __LEGAL__: JSON.stringify(legalFacts(env)) } };
    },
  };
}
