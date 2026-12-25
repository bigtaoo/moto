// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Rasenmäher',
  ride7: 'Gepäckwagen',
  ride8: 'Krankenhausbett',
  ride9: 'Autoscooter',
  ride10: 'Aufblasente',
  ride11: 'Testschlitten',
  blurb6: 'Vier Gänge, kein Messerschutz.',
  blurb7: 'Vom Flughafen geliehen. Für immer.',
  blurb8: 'Die Besuchszeit ist vorbei.',
  blurb9: 'Da steckt noch ein Chip drin.',
  blurb10: 'Nicht in die Nähe von Kakteen.',
  blurb11: 'Gebaut für eine Wand. Lenken musst du.',
  // their knacks: the name, and what it does
  kn_mow: 'Seitenauswurf',
  kn_mow_is: 'Wer dicht hinter dir klebt, frisst Gras und wird langsamer.',
  kn_bags: 'Ersatzkoffer',
  kn_bags_is: 'Dreimal fängt ein Koffer den Treffer ab. Er fällt und bringt den Nächsten zu Fall.',
  kn_drip: 'Tropf',
  kn_drip_is: 'Gibt beim Fahren alle paar Sekunden einen Trefferpunkt zurück.',
  kn_bumper: 'Gummiring',
  kn_bumper_is: 'Wer dich seitlich berührt, fliegt weg.',
  kn_bounce: 'Voller Luft',
  kn_bounce_is: 'Prallt über ein Auto hinweg und pumpt sich dann neu auf.',
  kn_launch: 'Katapult',
  kn_launch_is: 'Nach einem Sturz sofort wieder auf Tempo.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'Klasse {c}',
  rideTop: 'Legende',
  // a rival fell over a suitcase the player dropped
  intoBag: 'ÜBER DEIN GEPÄCK GESTOLPERT! +${n}',
};
