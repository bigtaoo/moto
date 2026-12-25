// The words of ./en.notes.ts; spread into ./tr.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Yeni gün sonraki yarıştan sonra',
  dayHeldWhy: 'Takvim bekliyor: yarışsız çok fazla gün geçti. Bir yarış bitir, bugüne yetişsin.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Şu anda kayıt yapılamıyor. Oyunu yeniler ya da kapatırsan kaydedilmemiş ilerlemen kaybolur.',
  saveCopy: 'İlerlemen kaydedildi ama yedeği kaydedilemedi.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Satın alma tamamlanmadı. Yine de ücret alındıysa, oyunu bir sonraki açışında ya da “Satın alımları geri yükle” ile gelir.',
  payBusy: 'Son paketin hâlâ işleniyor. Bu kez ücret alınmadı. Lütfen birazdan yeniden dene.',
  payHeld:
    'Mağaza bu satın alımı henüz onaylamadı, bu yüzden bir şey eklenmedi. Oyun her açılışta yeniden kontrol eder.',
};
