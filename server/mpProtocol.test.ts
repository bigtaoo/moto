import { describe, expect, it } from 'vitest';
import { NET, type NetInput as SimInput } from '../src/sim/netInput.ts';
import {
  BIT_ATTACK,
  BIT_BRAKE,
  BIT_CHARGE,
  BIT_DRAG,
  BIT_LEAVE,
  BIT_TAUNT,
  BITS_MAX,
  type NetInput,
  SEATS,
  STEER_MAX,
  TAP_BITS,
  TX_MAX,
} from './mpProtocol.ts';

// The relay keeps its own copy of the input format (the container has no src/); this keeps it equal to
// the sim's (§3.3.138, §3.3.139).

describe('the relay and the sim agree on the input', () => {
  it('has the same seats, ranges, bits and taps', () => {
    expect(SEATS).toBe(NET.seats);
    expect(TX_MAX).toBe(NET.txMax);
    expect(STEER_MAX).toBe(NET.steerMax);
    expect({
      brake: BIT_BRAKE,
      attack: BIT_ATTACK,
      charge: BIT_CHARGE,
      taunt: BIT_TAUNT,
      leave: BIT_LEAVE,
      drag: BIT_DRAG,
    }).toEqual(NET.bit);
    expect(TAP_BITS).toBe(NET.taps);
    expect(BITS_MAX).toBe(NET.bits);
  });

  it('has the same fields', () => {
    const a: NetInput = { seat: 1, tick: 2, tx: 3, steer: 4, bits: 5 };
    const b: SimInput = a;
    const c: NetInput = b;
    expect(Object.keys(c).sort()).toEqual(['bits', 'seat', 'steer', 'tick', 'tx']);
  });
});
