import { describe, expect, it } from 'vitest';
import { TIME_CAP_S } from '../src/sim/config.ts';
import { FrameBroadcast } from './frameBroadcast.ts';
import { WindowClock } from './mpClock.ts';
import { FakeClock } from './mpBot.ts';
import { BIT_ATTACK, BIT_BRAKE, CLIENT_MAX, foldInput, MAX_TICKS, parseClient, parseVersion } from './mpProtocol.ts';

const go = (tx = 0, steer = 0, bits = 0) => ({ tx, steer, bits });

describe('FrameBroadcast', () => {
  it('moves three ticks a pulse whether anyone sent anything or not', () => {
    const fb = new FrameBroadcast(3);
    expect(fb.tick()).toEqual({ to: 3, ins: [] });
    expect(fb.tick()).toEqual({ to: 6, ins: [] });
    expect(fb.frame).toBe(6);
  });

  it('lands an input in the window its arrival fell in, on the last tick without a clock', () => {
    const fb = new FrameBroadcast(3);
    fb.submit(0, go(10), 0.2);
    fb.submit(1, go(20), 1.5);
    fb.submit(2, go(30), 7);
    fb.submit(3, go(40));
    expect(fb.tick().ins.map((i) => [i.seat, i.tick])).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 3],
    ]);
  });

  it('never lands an input before one that arrived earlier', () => {
    const fb = new FrameBroadcast(3);
    fb.submit(4, go(), 2);
    fb.submit(1, go(), 0);
    const ins = fb.tick().ins;
    expect(ins.map((i) => i.tick)).toEqual([3, 3]);
    expect(ins.map((i) => i.seat)).toEqual([1, 4]);
  });

  it('folds two inputs of a seat on one tick: the later wins, an attack tap is kept', () => {
    const fb = new FrameBroadcast(3);
    fb.submit(2, go(5, 10, BIT_ATTACK | BIT_BRAKE), 1);
    fb.submit(2, go(6, -10, 0), 1);
    expect(fb.tick().ins).toEqual([{ seat: 2, tick: 2, tx: 6, steer: -10, bits: BIT_ATTACK }]);
    expect(foldInput({ seat: 0, tick: 1, ...go(0, 0, BIT_BRAKE) }, { seat: 0, tick: 1, ...go() }).bits).toBe(0);
  });

  it('carries leaves, and replays everything after a tick', () => {
    const fb = new FrameBroadcast(3);
    fb.submit(0, go(1), 0);
    fb.tick();
    fb.submit(1, go(2), 1);
    fb.leave(0, 2);
    expect(fb.tick()).toEqual({ to: 6, ins: [{ seat: 1, tick: 5, ...go(2) }], left: [{ seat: 0, tick: 6 }] });
    fb.tick();
    expect(fb.since(0)).toEqual({
      to: 9,
      ins: [
        { seat: 0, tick: 1, ...go(1) },
        { seat: 1, tick: 5, ...go(2) },
      ],
      left: [{ seat: 0, tick: 6 }],
    });
    expect(fb.since(5)).toEqual({ to: 9, ins: [], left: [{ seat: 0, tick: 6 }] });
    expect(fb.since(6)).toEqual({ to: 9, ins: [] });
  });

  it('WindowClock says how far into the window we are, in ticks', () => {
    const clock = new FakeClock();
    const w = new WindowClock(clock, 100, 3);
    w.restart();
    clock.advance(50);
    expect(w.offset()).toBeCloseTo(1.5);
  });
});

describe('protocol', () => {
  it('reads the messages a client may send, and nothing else', () => {
    expect(parseClient('{"type":"quick"}')).toEqual({ type: 'quick' });
    expect(parseClient('{"type":"join","code":"012345"}')).toEqual({ type: 'join', code: '012345' });
    // §3.3.144: a look is three small indices, on quick, create and join only
    expect(parseClient('{"type":"quick","look":[3,12,2]}')).toEqual({ type: 'quick', look: [3, 12, 2] });
    expect(parseClient('{"type":"create","look":[0,0,0]}')).toEqual({ type: 'create', look: [0, 0, 0] });
    expect(parseClient('{"type":"join","code":"012345","look":[1,2,3]}')).toEqual({
      type: 'join',
      code: '012345',
      look: [1, 2, 3],
    });
    expect(parseClient('{"type":"list","look":[1,2,3]}')).toEqual({ type: 'list' });
    expect(parseClient('{"type":"in","tx":-700,"steer":127,"bits":3,"seat":5}')).toEqual({
      type: 'in',
      tx: -700,
      steer: 127,
      bits: 3,
    });
    expect(parseClient('{"type":"hash","tick":150,"h":"0badf00d"}')).toEqual({
      type: 'hash',
      tick: 150,
      h: '0badf00d',
    });
    const key = 'a'.repeat(32);
    expect(parseClient(`{"type":"resume","code":"123456","key":"${key}","last":0}`)).toMatchObject({ key });
    for (const junk of [
      '',
      'null',
      '[]',
      '{"type":"nuke"}',
      '{"type":"join","code":"12345"}',
      '{"type":"quick","look":[1,2]}',
      '{"type":"quick","look":[1,2,3,4]}',
      '{"type":"create","look":[1,-1,0]}',
      '{"type":"create","look":[1,2,256]}',
      '{"type":"join","code":"012345","look":[1,2.5,0]}',
      '{"type":"quick","look":"red"}',
      '{"type":"quick","look":null}',
      '{"type":"in","tx":0.5,"steer":0,"bits":0}',
      '{"type":"in","tx":0,"steer":128,"bits":0}',
      '{"type":"in","tx":0,"steer":0,"bits":-1}',
      '{"type":"hash","tick":0,"h":"0badf00d"}',
      '{"type":"hash","tick":150,"h":"0BADF00D"}',
      `{"type":"resume","code":"123456","key":"${key}","last":-1}`,
      `{"type":"list","pad":"${'x'.repeat(CLIENT_MAX)}"}`,
    ]) {
      expect(parseClient(junk), junk).toBeNull();
    }
  });

  it('reads the version a socket opened with', () => {
    expect(parseVersion('53')).toBe(53);
    for (const bad of [null, '', '0', '-1', '53.0', '12345', 'x']) expect(parseVersion(bad)).toBeNull();
  });

  it('the relay backstop outlasts the sim time cap', () => {
    expect(MAX_TICKS).toBeGreaterThan(TIME_CAP_S * 30);
  });
});
