// The words of ./en.notes.ts; spread into ./de.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Neuer Tag nach dem nächsten Rennen',
  dayHeldWhy:
    'Der Kalender wartet: Zu viele Tage ohne Rennen sind vergangen. Fahr eins zu Ende, dann holt er bis heute auf.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Speichern klappt gerade nicht. Beim Neuladen oder Schließen geht Ungespeichertes verloren.',
  saveCopy: 'Dein Fortschritt ist gespeichert, nur die Sicherungskopie nicht.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Der Kauf hat nicht geklappt. Falls doch etwas abgebucht wurde, bekommst du alles beim nächsten Start oder über „Käufe wiederherstellen“.',
  payBusy: 'Dein letztes Paket wird noch bearbeitet. Diesmal wurde nichts abgebucht. Versuch es gleich noch einmal.',
  payHeld:
    'Der Shop hat diesen Kauf noch nicht bestätigt, deshalb wurde nichts gutgeschrieben. Das Spiel prüft es bei jedem Start erneut.',
};
