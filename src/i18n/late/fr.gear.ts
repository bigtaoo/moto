// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Tondeuse',
  ride7: 'Chariot à bagages',
  ride8: "Lit d'hôpital",
  ride9: 'Auto tamponneuse',
  ride10: 'Canard gonflable',
  ride11: "Chariot d'essai",
  blurb6: 'Quatre vitesses, aucun carter.',
  blurb7: "Emprunté à l'aéroport. Pour toujours.",
  blurb8: 'Les visites sont terminées.',
  blurb9: 'Il reste un jeton dedans.',
  blurb10: 'À tenir loin des cactus.',
  blurb11: 'Conçu pour un mur. À toi de le diriger.',
  // their knacks: the name, and what it does
  kn_mow: 'Éjection latérale',
  kn_mow_is: "Qui te colle de trop près mange de l'herbe et ralentit.",
  kn_bags: 'Valises de rechange',
  kn_bags_is: 'Trois fois, une valise encaisse à ta place. Elle tombe et fait trébucher le suivant.',
  kn_drip: 'Perfusion',
  kn_drip_is: 'Rend un point de vie toutes les quelques secondes.',
  kn_bumper: 'Anneau en caoutchouc',
  kn_bumper_is: 'Qui te touche sur le côté est projeté au loin.',
  kn_bounce: "Plein d'air",
  kn_bounce_is: 'Rebondit par-dessus une voiture, puis se regonfle.',
  kn_launch: 'Catapulte',
  kn_launch_is: 'De retour à pleine vitesse juste après une chute.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'classe {c}',
  rideTop: 'Légende',
  // a rival fell over a suitcase the player dropped
  intoBag: 'TRÉBUCHÉ SUR TES BAGAGES ! +${n}',
};
