// The words of ./en.notes.ts; spread into ./pt.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Novo dia após a próxima corrida',
  dayHeldWhy: 'O calendário está à espera: passaram dias demais sem corridas. Termine uma e ele volta à data de hoje.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Não dá para salvar agora. Se você recarregar ou fechar o jogo, perde o que não foi salvo.',
  saveCopy: 'Seu progresso está salvo, mas a cópia de segurança não.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'A compra não foi concluída. Se mesmo assim houve cobrança, tudo chega na próxima vez que você abrir o jogo ou tocar em “Restaurar compras”.',
  payBusy: 'Seu último pacote ainda está sendo processado. Desta vez nada foi cobrado. Tente de novo daqui a pouco.',
  payHeld:
    'A loja ainda não confirmou esta compra, então nada foi adicionado. O jogo verifica de novo sempre que é aberto.',
};
