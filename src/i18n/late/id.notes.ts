// The words of ./en.notes.ts; spread into ./id.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Hari baru setelah balapan berikutnya',
  dayHeldWhy:
    'Kalender menunggu: terlalu banyak hari lewat tanpa balapan. Selesaikan satu dan kalender menyusul ke hari ini.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Saat ini kemajuan tidak bisa disimpan. Jika dimuat ulang atau ditutup, yang belum tersimpan akan hilang.',
  saveCopy: 'Kemajuan tersimpan, tetapi salinan cadangannya belum.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Pembelian tidak berhasil. Jika saldo tetap terpotong, barangnya masuk saat game dibuka lagi atau lewat “Pulihkan pembelian”.',
  payBusy: 'Paket terakhirmu masih diproses. Kali ini tidak ada biaya. Coba lagi sebentar lagi.',
  payHeld:
    'Toko belum mengonfirmasi pembelian ini, jadi belum ada yang ditambahkan. Game memeriksanya lagi setiap kali dibuka.',
};
