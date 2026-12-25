// The words of ./en.notes.ts; spread into ./pl.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Nowy dzień po następnym wyścigu',
  dayHeldWhy: 'Kalendarz czeka: minęło zbyt wiele dni bez wyścigu. Ukończ jeden, a nadrobi do dzisiaj.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Zapis teraz nie działa. Po odświeżeniu lub zamknięciu gry stracisz niezapisane postępy.',
  saveCopy: 'Postępy są zapisane, ale ich kopia zapasowa nie.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Zakup się nie udał. Jeśli mimo to pobrano opłatę, wszystko dostaniesz przy następnym uruchomieniu gry lub po dotknięciu „Przywróć zakupy”.',
  payBusy: 'Poprzedni pakiet jest jeszcze przetwarzany. Tym razem nic nie pobrano. Spróbuj ponownie za chwilę.',
  payHeld: 'Sklep nie potwierdził jeszcze tego zakupu, więc nic nie dodano. Gra sprawdza to przy każdym uruchomieniu.',
};
