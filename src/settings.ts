// The player's settings: the pause menu's switches and the sound button, kept in the save and reported.
// The view (src/view/wiring.ts) applies what each one does to the sound, the screen and the stage; what
// is kept, and what the analytics hear, is here (S02: the view used to write the save itself).

import { storeSave, type Save } from './meta';
import * as funnel from './funnel';

/** Kept and reported: every change goes through here. */
function kept(save: Save, name: string, value: string | boolean): void {
  storeSave(save);
  funnel.event('settings_changed', { setting: name, value });
}

/** Each setting, switched in the save. */
export const change = {
  sound: (s: Save, on: boolean): void => {
    s.muted = !on;
    kept(s, 'sound', on);
  },
  music: (s: Save, on: boolean): void => {
    s.musicOff = !on;
    kept(s, 'music', on);
  },
  sfx: (s: Save, on: boolean): void => {
    s.sfxOff = !on;
    kept(s, 'sfx', on);
  },
  haptics: (s: Save, on: boolean): void => {
    s.hapticsOff = !on;
    kept(s, 'haptics', on);
  },
  /** The camera's shake and the slow motion; off is the save's `calm`. */
  shake: (s: Save, on: boolean): void => {
    s.calm = !on;
    kept(s, 'shake', on);
  },
  quality: (s: Save, q: Save['quality']): void => {
    s.quality = q;
    kept(s, 'quality', q);
  },
  /** The player's own language; null is the platform's. */
  lang: (s: Save, l: Save['lang']): void => {
    s.lang = l;
    kept(s, 'lang', l ?? 'auto');
  },
};
