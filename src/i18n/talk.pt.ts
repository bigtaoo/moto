// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Essa faixa é minha.', 'Devia ter freado!', 'Ei, essa é minha faixa!'], // Bumper
  ['Uhuuul!', 'Ops! Foi mal! Só que não!', 'Uou-uou-uou!'], // Wobbles
  ['Você vai me pagar!', 'Eu avisei.', 'Ai! De novo?!'], // Dent
  ['Valeu pelo vácuo!', 'Grudado em você!', 'Ei, não vale!'], // Sticker
  ['Perto demais!', 'Desculpa! Desculpa!', 'Por que eu?!'], // Nugget
  ['Te vejo na chegada!', 'Sai da frente!', 'Cuidado com a pintura!'], // Torque
  ['Ooh, é meu!', 'Achado não é roubado!', 'Ei, eu que achei!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Espaguete de piscina', 'ESPAGUETE DE PISCINA!'],
    chicken: ['Galinha de borracha', 'GALINHA DE BORRACHA!'],
    cone: ['Cone', 'CONE!'],
    foam: ['Extintor', 'EXTINTOR!'],
    // G17
    plunger: ['Desentupidor', 'DESENTUPIDOR!'],
    baguette: ['Baguete', 'BAGUETE!'],
    hammer: ['Martelo inflável', 'MARTELO INFLÁVEL!'],
    mop: ['Esfregão', 'ESFREGÃO!'],
    sign: ['Placa de trânsito', 'PLACA DE TRÂNSITO!'],
  },
  took: '{name} PEGOU SUA ARMA!',
  perk: {
    magnet: ['Braços longos', 'Pega armas na estrada de mais longe.'],
    two: ['Cestão', 'Leva uma segunda arma para quando a primeira acabar.'],
    swivel: ['Assento giratório', 'O golpe acerta pilotos dos dois lados.'],
    grip: ['Pneus firmes', 'Óleo e gelo não a atrapalham.'],
    rocket: ['Descarga turbo', 'Golpes carregados carregam duas vezes mais rápido.'],
    heavy: ['Ferro fundido', 'Seus golpes empurram muito mais longe.'],
  },
  cue: {
    cones: 'Lá vão cones!',
    oil: 'Cuidado com o óleo!',
    buggy: 'SEGURANÇA! Aqui!',
    ice: 'Vai escorregar!',
    foam: 'Fica parado!',
  },
};
