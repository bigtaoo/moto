// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Cortador de grama',
  ride7: 'Carrinho de bagagem',
  ride8: 'Cama de hospital',
  ride9: 'Carrinho bate-bate',
  ride10: 'Pato inflável',
  ride11: 'Trenó de teste',
  blurb6: 'Quatro marchas, nenhuma proteção.',
  blurb7: 'Emprestado do aeroporto. Para sempre.',
  blurb8: 'O horário de visita acabou.',
  blurb9: 'Ainda tem uma ficha dentro.',
  blurb10: 'Manter longe de cactos.',
  blurb11: 'Feito para um muro. Você dirige.',
  // their knacks: the name, and what it does
  kn_mow: 'Saída lateral',
  kn_mow_is: 'Quem cola atrás de você come grama e perde velocidade.',
  kn_bags: 'Malas extras',
  kn_bags_is: 'As malas levam três golpes por você, caem e derrubam quem vem atrás.',
  kn_drip: 'Soro',
  kn_drip_is: 'Recupera um ponto de vida a cada poucos segundos.',
  kn_bumper: 'Anel de borracha',
  kn_bumper_is: 'Quem encosta do seu lado é arremessado.',
  kn_bounce: 'Cheio de ar',
  kn_bounce_is: 'Quica por cima de um carro e depois enche de novo.',
  kn_launch: 'Catapulta',
  kn_launch_is: 'Volta à velocidade máxima logo após uma queda.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'classe {c}',
  rideTop: 'Lenda',
  // a rival fell over a suitcase the player dropped
  intoBag: 'TROPEÇOU NA SUA BAGAGEM! +${n}',
};
