// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Meine Spur jetzt.', 'Hättest bremsen sollen!', 'Hey, meine Spur!'], // Bumper
  ['Juhuuu!', 'Ups! Sorry! Nicht sorry!', 'Hoppla-hoppla!'], // Wobbles
  ['Das zahlst du mir!', 'Hab ich doch gesagt.', 'Au! Schon wieder?!'], // Dent
  ['Danke fürs Ziehen!', 'Klebe an dir!', 'Hey, unfair!'], // Sticker
  ['Zu nah! Zu nah!', 'Tut mir leid!', 'Warum ich?!'], // Nugget
  ['Wir sehen uns im Ziel!', 'Aus dem Weg!', 'Pass auf den Lack auf!'], // Torque
  ['Ooh, meins!', "Wer's findet, dem gehört's!", 'Hey, das hab ich gefunden!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Schwimmnudel', 'SCHWIMMNUDEL!'],
    chicken: ['Gummihuhn', 'GUMMIHUHN!'],
    cone: ['Leitkegel', 'LEITKEGEL!'],
    foam: ['Feuerlöscher', 'FEUERLÖSCHER!'],
    // G17
    plunger: ['Pömpel', 'PÖMPEL!'],
    baguette: ['Baguette', 'BAGUETTE!'],
    hammer: ['Quietschhammer', 'QUIETSCHHAMMER!'],
    mop: ['Wischmopp', 'WISCHMOPP!'],
    sign: ['Straßenschild', 'STRASSENSCHILD!'],
  },
  took: '{name} HAT ES GESCHNAPPT!',
  perk: {
    magnet: ['Lange Arme', 'Schnappt Waffen von der Straße aus größerer Entfernung.'],
    two: ['Großer Korb', 'Hat eine zweite Waffe dabei, wenn die erste weg ist.'],
    swivel: ['Drehsitz', 'Ein Schlag trifft Fahrer auf beiden Seiten.'],
    grip: ['Sichere Reifen', 'Öl und Glätte bringen ihn nicht aus der Ruhe.'],
    rocket: ['Turbospülung', 'Schwinger laden doppelt so schnell.'],
    heavy: ['Gusseisen', 'Seine Schläge schieben Fahrer viel weiter.'],
  },
  cue: {
    cones: 'Achtung, Hütchen!',
    oil: 'Vorsicht, Öl!',
    buggy: 'SECURITY! Hierher!',
    ice: 'Eiskalt erwischt!',
    foam: 'Stillhalten!',
  },
};
