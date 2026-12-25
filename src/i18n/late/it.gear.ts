// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Tosaerba',
  ride7: 'Carrello bagagli',
  ride8: "Letto d'ospedale",
  ride9: 'Autoscontro',
  ride10: 'Papera gonfiabile',
  ride11: 'Slitta di prova',
  blurb6: 'Quattro marce, nessuna protezione.',
  blurb7: "In prestito dall'aeroporto. Per sempre.",
  blurb8: "L'orario di visita è finito.",
  blurb9: "C'è ancora un gettone dentro.",
  blurb10: 'Tenere lontano dai cactus.',
  blurb11: 'Fatta per un muro. A te lo sterzo.',
  // their knacks: the name, and what it does
  kn_mow: 'Scarico laterale',
  kn_mow_is: 'Chi ti sta attaccato mangia erba e rallenta.',
  kn_bags: 'Valigie di scorta',
  kn_bags_is: 'Tre colpi finiscono su una valigia. Cade e fa inciampare chi segue.',
  kn_drip: 'Flebo',
  kn_drip_is: 'Restituisce un punto vita ogni pochi secondi.',
  kn_bumper: 'Anello di gomma',
  kn_bumper_is: 'Chi ti tocca di lato viene scagliato via.',
  kn_bounce: "Piena d'aria",
  kn_bounce_is: "Rimbalza sopra un'auto, poi si rigonfia.",
  kn_launch: 'Catapulta',
  kn_launch_is: 'Di nuovo a tutta velocità subito dopo una caduta.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'classe {c}',
  rideTop: 'Leggenda',
  // a rival fell over a suitcase the player dropped
  intoBag: 'INCIAMPATO NEI TUOI BAGAGLI! +${n}',
};
