// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Ten pas jest mój.', 'Trzeba było hamować!', 'Hej, to mój pas!'], // Bumper
  ['Juhuuu!', 'Ups! Sorki! Albo nie!', 'Ło-ło-ło!'], // Wobbles
  ['Zapłacisz mi za to!', 'A nie mówiłem.', 'Au! Znowu?!'], // Dent
  ['Dzięki za holowanie!', 'Przykleiłem się!', 'Hej, nie fair!'], // Sticker
  ['Za blisko! Za blisko!', 'Przepraszam!', 'Czemu ja?!'], // Nugget
  ['Do zobaczenia na mecie!', 'Z drogi!', 'Uważaj na lakier!'], // Torque
  ['Ooo, moje!', 'Znalezione, nie kradzione!', 'Hej, ja to znalazłem!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Makaron piankowy', 'MAKARON PIANKOWY!'],
    chicken: ['Gumowy kurczak', 'GUMOWY KURCZAK!'],
    cone: ['Pachołek', 'PACHOŁEK!'],
    foam: ['Gaśnica', 'GAŚNICA!'],
    // G17
    plunger: ['Przepychacz', 'PRZEPYCHACZ!'],
    baguette: ['Bagietka', 'BAGIETKA!'],
    hammer: ['Dmuchany młot', 'DMUCHANY MŁOT!'],
    mop: ['Mop', 'MOP!'],
    sign: ['Znak drogowy', 'ZNAK DROGOWY!'],
  },
  took: '{name} ZGARNIA TWOJĄ BROŃ!',
  perk: {
    magnet: ['Długie ręce', 'Zbiera broń z drogi z większej odległości.'],
    two: ['Duży kosz', 'Wozi drugą broń na zapas, gdy pierwszej zabraknie.'],
    swivel: ['Obrotowe siedzisko', 'Cios trafia rywali po obu stronach.'],
    grip: ['Pewne opony', 'Olej i lód nic jej nie robią.'],
    rocket: ['Turbospłuczka', 'Potężne ciosy ładują się dwa razy szybciej.'],
    heavy: ['Żeliwo', 'Jej ciosy odpychają rywali dużo dalej.'],
  },
  cue: {
    cones: 'Uwaga, pachołki!',
    oil: 'Uwaga na olej!',
    buggy: 'OCHRONA! Tutaj!',
    ice: 'Ślisko będzie!',
    foam: 'Nie ruszaj się!',
  },
};
