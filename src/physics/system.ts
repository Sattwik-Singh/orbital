import type { BodyInit, SystemOptions, SystemState } from './types';
import { computeAccelerations } from './gravity';

export function createSystem(bodies: BodyInit[], opts: SystemOptions = {}): SystemState {
  const n = bodies.length;
  const s: SystemState = {
    n,
    mass: new Float64Array(n),
    pos: new Float64Array(3 * n),
    vel: new Float64Array(3 * n),
    acc: new Float64Array(3 * n),
    t: opts.t ?? 0,
    G: opts.G ?? 1,
    softening: opts.softening ?? 0,
  };
  bodies.forEach((b, i) => {
    s.mass[i] = b.mass;
    s.pos.set(b.pos, 3 * i);
    s.vel.set(b.vel, 3 * i);
  });
  computeAccelerations(s);
  return s;
}

export function cloneSystem(s: SystemState): SystemState {
  return {
    n: s.n,
    mass: s.mass.slice(),
    pos: s.pos.slice(),
    vel: s.vel.slice(),
    acc: s.acc.slice(),
    t: s.t,
    G: s.G,
    softening: s.softening,
  };
}

export function totalMass(s: SystemState): number {
  let m = 0;
  for (let i = 0; i < s.n; i++) m += s.mass[i];
  return m;
}

/**
 * Shift to the centre-of-mass frame: afterwards Σ m r = 0 and Σ m v = 0.
 * A Galilean transformation — it changes no physics, it only stops the
 * system drifting out of view.
 */
export function toCenterOfMassFrame(s: SystemState): void {
  const M = totalMass(s);
  if (M === 0) return;
  const c = [0, 0, 0], p = [0, 0, 0];
  for (let i = 0; i < s.n; i++) {
    for (let k = 0; k < 3; k++) {
      c[k] += s.mass[i] * s.pos[3 * i + k];
      p[k] += s.mass[i] * s.vel[3 * i + k];
    }
  }
  for (let i = 0; i < s.n; i++) {
    for (let k = 0; k < 3; k++) {
      s.pos[3 * i + k] -= c[k] / M;
      s.vel[3 * i + k] -= p[k] / M;
    }
  }
}

/** Return a new state with one body appended. */
export function withBodyAdded(s: SystemState, b: BodyInit): SystemState {
  const n = s.n + 1;
  const out: SystemState = {
    ...s,
    n,
    mass: new Float64Array(n),
    pos: new Float64Array(3 * n),
    vel: new Float64Array(3 * n),
    acc: new Float64Array(3 * n),
  };
  out.mass.set(s.mass.subarray(0, s.n));
  out.pos.set(s.pos.subarray(0, 3 * s.n));
  out.vel.set(s.vel.subarray(0, 3 * s.n));
  out.mass[s.n] = b.mass;
  out.pos.set(b.pos, 3 * s.n);
  out.vel.set(b.vel, 3 * s.n);
  computeAccelerations(out);
  return out;
}

/** Return a new state with body `index` removed. */
export function withBodyRemoved(s: SystemState, index: number): SystemState {
  const n = s.n - 1;
  const out: SystemState = {
    ...s,
    n,
    mass: new Float64Array(n),
    pos: new Float64Array(3 * n),
    vel: new Float64Array(3 * n),
    acc: new Float64Array(3 * n),
  };
  let k = 0;
  for (let i = 0; i < s.n; i++) {
    if (i === index) continue;
    out.mass[k] = s.mass[i];
    for (let c = 0; c < 3; c++) {
      out.pos[3 * k + c] = s.pos[3 * i + c];
      out.vel[3 * k + c] = s.vel[3 * i + c];
    }
    k++;
  }
  computeAccelerations(out);
  return out;
}
