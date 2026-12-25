// The words of ./en.notes.ts; spread into ./fr.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Nouveau jour après ta prochaine course',
  dayHeldWhy: 'Le calendrier attend : trop de jours ont passé sans course. Termines-en une et il se remettra à jour.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Sauvegarde impossible pour l’instant. Recharger ou fermer le jeu effacera ce qui n’est pas sauvegardé.',
  saveCopy: 'Ta progression est sauvegardée, mais pas sa copie de secours.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'L’achat n’a pas abouti. Si tu as quand même été débité, tout arrivera à la prochaine ouverture du jeu ou avec « Restaurer les achats ».',
  payBusy:
    'Ton dernier pack est encore en cours de traitement. Rien n’a été débité cette fois. Réessaie un peu plus tard.',
  payHeld:
    'La boutique n’a pas encore confirmé cet achat, rien n’a donc été ajouté. Le jeu vérifie à chaque ouverture.',
};
