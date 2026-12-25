// The words of ./en.notes.ts; spread into ./it.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Nuovo giorno dopo la prossima gara',
  dayHeldWhy:
    'Il calendario aspetta: sono passati troppi giorni senza gare. Finiscine una e tornerà alla data di oggi.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Al momento non si può salvare. Se ricarichi o chiudi il gioco, perdi i progressi non salvati.',
  saveCopy: 'I tuoi progressi sono salvati, ma la copia di riserva no.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'L’acquisto non è andato a buon fine. Se l’importo è stato comunque addebitato, riceverai tutto alla prossima apertura o con «Ripristina acquisti».',
  payBusy: 'L’ultimo pacchetto è ancora in elaborazione. Stavolta non ti è stato addebitato nulla. Riprova tra poco.',
  payHeld:
    'Il negozio non ha ancora confermato questo acquisto, quindi non è stato aggiunto nulla. Il gioco ricontrolla a ogni apertura.',
};
