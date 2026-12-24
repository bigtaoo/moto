// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Questa corsia è mia.', 'Dovevi frenare!', 'Ehi, è la mia corsia!'], // Bumper
  ['Uiii!', 'Ops! Scusa! Mica tanto!', 'Uoh-uoh-uoh!'], // Wobbles
  ['Me la pagherai!', "Te l'avevo detto.", 'Ahi! Ancora?!'], // Dent
  ['Grazie per la scia!', 'Incollato a te!', 'Ehi, non vale!'], // Sticker
  ['Troppo vicino!', 'Scusa! Scusa!', 'Perché proprio io?!'], // Nugget
  ['Ci vediamo al traguardo!', 'Togliti!', 'Attento alla vernice!'], // Torque
  ['Ooh, mio!', 'Chi trova tiene!', "Ehi, l'ho trovato io!"], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Tubo di gommapiuma', 'TUBO DI GOMMAPIUMA!'],
    chicken: ['Pollo di gomma', 'POLLO DI GOMMA!'],
    cone: ['Cono stradale', 'CONO!'],
    foam: ['Estintore', 'ESTINTORE!'],
    // G17
    plunger: ['Sturalavandini', 'STURALAVANDINI!'],
    baguette: ['Baguette', 'BAGUETTE!'],
    hammer: ['Martello gonfiabile', 'MARTELLO GONFIABILE!'],
    mop: ['Mocio', 'MOCIO!'],
    sign: ['Cartello stradale', 'CARTELLO STRADALE!'],
  },
  took: '{name} TE L’HA PRESA!',
  perk: {
    magnet: ['Braccia lunghe', 'Raccoglie le armi dalla strada da più lontano.'],
    two: ['Cestone', 'Porta una seconda arma per quando perdi la prima.'],
    swivel: ['Sedile girevole', 'Un colpo raggiunge i piloti su entrambi i lati.'],
    grip: ['Gomme sicure', 'Olio e ghiaccio non la disturbano.'],
    rocket: ['Scarico turbo', 'I colpi caricati si caricano il doppio più in fretta.'],
    heavy: ['Ghisa', 'I suoi colpi spingono molto più lontano.'],
  },
  cue: {
    cones: 'Arrivano i coni!',
    oil: 'Attento all’olio!',
    buggy: 'SICUREZZA! Qui!',
    ice: 'Si scivola!',
    foam: 'Fermo lì!',
  },
};
