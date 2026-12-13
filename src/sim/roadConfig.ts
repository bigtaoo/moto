// The road's features: their slots, the roadworks, the shortcut trail and the ramps. Tuning numbers like
// the rest in config.ts, moved here unchanged by T02 (§3.3.118) to keep that file under its length. Units:
// metres, seconds, m/s.

/**
 * Road features, placed per race (their own dice) in evenly spaced slots over this stretch of the race,
 * each moved up to `jitter` of a slot either way.
 */
export const FEATURES = { from: 0.14, to: 0.9, jitter: 0.25 };

/**
 * Construction zone: cones close the right lane (lane 3) for `len` metres. They funnel in over `taper`
 * metres before it and out over `out` after; riders keep left of `edge`. A rider who hits the cones
 * faster than crashSpeed goes down; cars merge out of the lane within carMerge metres of the cones.
 */
export const WORKS = { len: [90, 150] as const, taper: 26, out: 14, edge: 3.1, crashSpeed: 10, carMerge: 40 };

/**
 * Shortcut trail: a dirt track just outside the barrier on one side. The barrier opens for `gap` metres
 * at its start (get across before it closes again, or hit its end post) and for `merge` metres at its
 * end, where the trail runs back onto the road. Riders on it keep between inner and outer, ride at `top`
 * of their speed, but every metre there counts `gain` metres of the road: it cuts a corner. Past `split`
 * a rider is off the road (riders on it and on the road can't touch or hit each other). Rivals decide
 * once per trail whether to take it: take[0] + take[1] * awareness.
 */
export const CUT = {
  len: [150, 210] as const,
  gap: 24,
  merge: 22,
  split: 8.2,
  inner: 9.9,
  outer: 13.3,
  mid: 11.6,
  gain: 1.3,
  top: 0.9,
  take: [0.3, 0.55] as const,
  look: 90,
  lineUp: 60,
};

/**
 * Ramps: one in a lane (cars keep out of that lane from before..after it), one mid-trail. Over it faster
 * than minSpeed sends a rider flying for `air` seconds per m/s: no blows either way, no traffic, and the
 * speed frozen at what the ramp was taken at. Landing gives `boost` speed, and landing on a rider (stomp)
 * knocks them off. `airSteer` is what a lean in the air is worth, as a fraction of the rider's own steering
 * speed on the road (3.3.80): it used to be nothing at all, and a jump at 30 m/s is a full second of road --
 * about a lane and a half of it -- crossed with the hands tied, so the player came down in whatever lane the
 * ramp pointed them at and ate the car standing in it. At 0.45 the base bike moves 3.8 m/s up there: enough
 * to pick which lane to come down in, not enough to cross the road. It is a lean, not a carve.
 */
export const RAMP = {
  halfW: 1.2,
  trailHalfW: 1.7,
  air: 0.035,
  airSteer: 0.45,
  minSpeed: 10,
  boost: 1.08,
  stompX: 1.1,
  stompZ: 1.6,
  before: 10,
  after: 3,
};
