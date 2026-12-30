import type { BoxKey } from './en.box';

export const WORDS: Record<BoxKey, string> = {
  // G05
  what: 'Cada caja trae tres cosas. Te quedas con una.',
  first: 'Abre la caja que te está esperando.',
  paper: 'Caja de cartón',
  iron: 'Caja de hierro',
  safe: 'Caja fuerte',
  pick: 'Quédate con una:',
  all: 'Quedarse las tres',
  got: 'Ya es tuyo:',
  open: 'Abrir',
  next: 'Siguiente caja ({n})',
  ready: 'Cajas por abrir: {n}',
  left: 'Carreras para la próxima caja: {n}',
  how: 'De dónde salen las cajas',
  byRaces: 'Cada {n} carreras. Fuera de la copa cuentan menos.',
  byCup: 'Una copa en el top 3',
  byTitle: 'Un título de temporada',
  mine: 'En uso',
  soon: 'Próximo desbloqueo',
  // P12
  odds: 'Probabilidades',
  oddsNow: 'Estas son tus probabilidades reales ahora mismo. Cambian según avanzas.',
  whose: 'De quién son las cartas',
  pity: 'En una de las próximas {n} cajas de cartón seguro que hay cartas de {name}.',
  pitySure: 'En tu próxima caja de cartón seguro que hay cartas de {name}.',
  quality: 'Calidad del equipo',
  eachSlot: 'Cada uno de los {n} huecos: {p}',
  eachSet: 'Cada uno de los {n} conjuntos: {p}',
  // §3.3.273
  rideFit: 'Estrella {n} puesta. Tu vehículo aguanta mejor los golpes.',
  armFit: 'Estrella {n} puesta. Ahora pega más fuerte.',
};
