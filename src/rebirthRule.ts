// The rebuild's rule (S13), apart from the rebuild itself (src/rebirth.ts, not on the first screen): T06
// puts the way in on the title card the moment a career qualifies, so the title needs the rule and nothing
// else. §3.3.123 kept this rule (the Legend title, then +1 endless stage more than the rebuilds so far) over
// the plan's earlier "after three seasons" wording, which docs/全面升级方案.md now points here for.

import type { Save } from './meta';
import { TIERS } from './sim/ladder';

/** The endless level (`save.endless`, "+N") the next rebuild asks for: +1 for the first, +2 the second... */
export const rebirthNeed = (save: Save): number => 1 + save.reborn;

/** Whether this career can go back to the factory now. */
export const canRebuild = (save: Save): boolean => save.tier === TIERS.length - 1 && save.endless >= rebirthNeed(save);
