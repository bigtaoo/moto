// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Cortacésped',
  ride7: 'Carro de equipaje',
  ride8: 'Cama de hospital',
  ride9: 'Coche de choque',
  ride10: 'Pato hinchable',
  ride11: 'Trineo de pruebas',
  blurb6: 'Cuatro marchas, sin protector.',
  blurb7: 'Prestado del aeropuerto. Para siempre.',
  blurb8: 'Se acabó la hora de visita.',
  blurb9: 'Aún tiene una ficha dentro.',
  blurb10: 'No acercar a los cactus.',
  blurb11: 'Hecho para un muro. Tú lo diriges.',
  // their knacks: the name, and what it does
  kn_mow: 'Salida lateral',
  kn_mow_is: 'Quien te pisa los talones come hierba y pierde velocidad.',
  kn_bags: 'Maletas de sobra',
  kn_bags_is: 'Tres golpes los recibe una maleta. Cae y hace tropezar al siguiente.',
  kn_drip: 'Gotero',
  kn_drip_is: 'Recupera un punto de vida cada pocos segundos.',
  kn_bumper: 'Aro de goma',
  kn_bumper_is: 'Quien te toca de lado sale despedido.',
  kn_bounce: 'Lleno de aire',
  kn_bounce_is: 'Rebota por encima de un coche y luego vuelve a inflarse.',
  kn_launch: 'Catapulta',
  kn_launch_is: 'Recupera la velocidad al momento tras una caída.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'clase {c}',
  rideTop: 'Leyenda',
  // a rival fell over a suitcase the player dropped
  intoBag: '¡TROPEZÓ CON TU EQUIPAJE! +${n}',
};
