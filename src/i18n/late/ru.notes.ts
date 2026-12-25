// The words of ./en.notes.ts; spread into ./ru.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Новый день — после гонки',
  dayHeldWhy: 'Календарь ждёт: слишком много дней прошло без гонок. Закончи одну, и он догонит сегодняшний день.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Сейчас прогресс не сохраняется. Если обновить страницу или закрыть игру, несохранённое пропадёт.',
  saveCopy: 'Прогресс сохранён, а его резервная копия — нет.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Покупка не прошла. Если деньги всё же списались, всё придёт при следующем запуске игры или по кнопке «Восстановить покупки».',
  payBusy: 'Прошлый пакет ещё обрабатывается. В этот раз деньги не списаны. Попробуйте чуть позже.',
  payHeld:
    'Магазин ещё не подтвердил эту покупку, поэтому пока ничего не добавлено. Игра проверяет её при каждом запуске.',
};
