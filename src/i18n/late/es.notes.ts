// The words of ./en.notes.ts; spread into ./es.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Nuevo día tras tu próxima carrera',
  dayHeldWhy: 'El calendario espera: han pasado demasiados días sin correr. Termina una carrera y se pondrá al día.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Ahora mismo no se puede guardar. Si recargas o cierras el juego, pierdes lo que no se ha guardado.',
  saveCopy: 'Tu progreso está guardado, pero su copia de seguridad no.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'La compra no se completó. Si aun así se te cobró, lo recibirás al volver a abrir el juego o al pulsar «Restaurar compras».',
  payBusy: 'Tu último paquete aún se está procesando. Esta vez no se te ha cobrado. Inténtalo de nuevo en un rato.',
  payHeld:
    'La tienda aún no ha confirmado esta compra, así que no se ha añadido nada. El juego lo comprueba cada vez que lo abres.',
};
