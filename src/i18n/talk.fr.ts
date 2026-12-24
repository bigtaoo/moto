// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['À moi, cette voie.', 'Fallait freiner !', "Hé, c'est ma voie !"], // Bumper
  ['Youpiii !', 'Oups ! Pardon ! Ou pas !', 'Wouah-wouah !'], // Wobbles
  ['Tu vas me le payer !', "Je t'avais prévenu.", 'Aïe ! Encore ?!'], // Dent
  ["Merci pour l'aspiration !", 'Collé à toi !', 'Hé, pas juste !'], // Sticker
  ['Trop près ! Trop près !', 'Pardon ! Pardon !', 'Pourquoi moi ?!'], // Nugget
  ["On se voit à l'arrivée !", 'Pousse-toi !', 'Attention à ma peinture !'], // Torque
  ["Ooh, c'est à moi !", 'Qui trouve garde !', "Hé, je l'ai trouvé !"], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Frite en mousse', 'FRITE EN MOUSSE !'],
    chicken: ['Poulet en caoutchouc', 'POULET EN CAOUTCHOUC !'],
    cone: ['Cône de chantier', 'CÔNE !'],
    foam: ['Extincteur', 'EXTINCTEUR !'],
    // G17
    plunger: ['Ventouse', 'VENTOUSE !'],
    baguette: ['Baguette', 'BAGUETTE !'],
    hammer: ['Marteau gonflable', 'MARTEAU GONFLABLE !'],
    mop: ['Serpillière', 'SERPILLIÈRE !'],
    sign: ['Panneau', 'PANNEAU !'],
  },
  took: '{name} T’A PRIS TON ARME !',
  perk: {
    magnet: ['Bras longs', 'Ramasse les armes sur la route de plus loin.'],
    two: ['Grand panier', 'Porte une deuxième arme pour quand la première est perdue.'],
    swivel: ['Siège pivotant', 'Un coup touche les pilotes des deux côtés.'],
    grip: ['Pneus sûrs', 'L’huile et les plaques glissantes ne la gênent pas.'],
    rocket: ['Chasse turbo', 'Les coups chargés se préparent deux fois plus vite.'],
    heavy: ['Fonte', 'Ses coups repoussent les pilotes bien plus loin.'],
  },
  cue: {
    cones: 'Attention, cônes !',
    oil: 'Gare à l’huile !',
    buggy: 'SÉCURITÉ ! Par ici !',
    ice: 'Ça va glisser !',
    foam: 'Bouge pas !',
  },
};
