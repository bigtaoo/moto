// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Este carril es mío.', '¡Haber frenado!', '¡Eh, ese es mi carril!'], // Bumper
  ['¡Yujuuu!', '¡Ups! ¡Perdón! ¡O no!', '¡Uoh-uoh-uoh!'], // Wobbles
  ['¡Me las pagarás!', 'Te lo dije.', '¡Ay! ¿¡Otra vez!?'], // Dent
  ['¡Gracias por el rebufo!', '¡Pegado a ti!', '¡Eh, no vale!'], // Sticker
  ['¡Muy cerca! ¡Muy cerca!', '¡Perdón! ¡Perdón!', '¿¡Por qué yo!?'], // Nugget
  ['¡Nos vemos en la meta!', '¡Quita de en medio!', '¡Cuidado con la pintura!'], // Torque
  ['¡Ooh, mío!', '¡Quien lo halla, se lo queda!', '¡Eh, eso lo vi yo!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Churro de piscina', '¡CHURRO DE PISCINA!'],
    chicken: ['Pollo de goma', '¡POLLO DE GOMA!'],
    cone: ['Cono', '¡CONO!'],
    foam: ['Extintor', '¡EXTINTOR!'],
    // G17
    plunger: ['Desatascador', '¡DESATASCADOR!'],
    baguette: ['Baguete', '¡BAGUETE!'],
    hammer: ['Martillo hinchable', '¡MARTILLO HINCHABLE!'],
    mop: ['Fregona', '¡FREGONA!'],
    sign: ['Señal de tráfico', '¡SEÑAL DE TRÁFICO!'],
  },
  took: '¡{name} SE LO LLEVÓ!',
  perk: {
    magnet: ['Brazos largos', 'Recoge armas del suelo desde más lejos.'],
    two: ['Cesta grande', 'Lleva un arma de repuesto para cuando pierdes la primera.'],
    swivel: ['Asiento giratorio', 'Los golpes alcanzan a ambos lados.'],
    grip: ['Ruedas firmes', 'El aceite y el hielo no le afectan.'],
    rocket: ['Descarga turbo', 'Los golpes cargados se cargan el doble de rápido.'],
    heavy: ['Hierro fundido', 'Sus golpes empujan mucho más lejos.'],
  },
  cue: {
    cones: '¡Ahí van conos!',
    oil: '¡Cuidado con el aceite!',
    buggy: '¡SEGURIDAD! ¡Aquí!',
    ice: '¡A patinar!',
    foam: '¡Quieto!',
  },
};
