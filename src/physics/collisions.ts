import type { SystemState } from './types';
import { computeAccelerations } from './gravity';

/**
 * Collision model: perfectly inelastic merging.
 *
 * When two bodies' physical radii overlap they are replaced by one body with
 *   m = m1 + m2,  r = centre of mass,  v = (m1 v1 + m2 v2) / m.
 * Mass and linear momentum are conserved exactly. Kinetic energy is NOT: the
 * relative kinetic energy is dissipated (physically: heat and deformation),
 * and the mutual potential energy of the pair leaves the bookkeeping. A merge
 * is therefore a physical event that changes E — not a numerical error — and
 * the runtime logs it and re-baselines the energy diagnostic.
 */

/** First overlapping pair (i < j), or null. O(n²). */
export function findCollision(s: SystemState, radius: ArrayLike<number>): [number, number] | null {
  const { n, pos } = s;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = pos[3 * j] - pos[3 * i];
      const dy = pos[3 * j + 1] - pos[3 * i + 1];
      const dz = pos[3 * j + 2] - pos[3 * i + 2];
      const R = radius[i] + radius[j];
      if (R > 0 && dx * dx + dy * dy + dz * dz < R * R) return [i, j];
    }
  }
  return null;
}

/**
 * Merge bodies i and j (i < j). The merged body takes slot i; slot j is
 * removed. Returns a new state with n - 1 bodies.
 */
export function mergeBodies(s: SystemState, i: number, j: number): SystemState {
  if (!(i < j)) throw new Error('mergeBodies requires i < j');
  const n = s.n - 1;
  const out: SystemState = {
    ...s,
    n,
    mass: new Float64Array(n),
    pos: new Float64Array(3 * n),
    vel: new Float64Array(3 * n),
    acc: new Float64Array(3 * n),
  };
  const mi = s.mass[i], mj = s.mass[j];
  const m = mi + mj;
  let k = 0;
  for (let b = 0; b < s.n; b++) {
    if (b === j) continue;
    if (b === i) {
      out.mass[k] = m;
      for (let c = 0; c < 3; c++) {
        out.pos[3 * k + c] = (mi * s.pos[3 * i + c] + mj * s.pos[3 * j + c]) / m;
        out.vel[3 * k + c] = (mi * s.vel[3 * i + c] + mj * s.vel[3 * j + c]) / m;
      }
    } else {
      out.mass[k] = s.mass[b];
      for (let c = 0; c < 3; c++) {
        out.pos[3 * k + c] = s.pos[3 * b + c];
        out.vel[3 * k + c] = s.vel[3 * b + c];
      }
    }
    k++;
  }
  computeAccelerations(out);
  return out;
}

/** Radius of a merged body assuming volume (constant density) is conserved. */
export function mergedRadius(r1: number, r2: number): number {
  return Math.cbrt(r1 * r1 * r1 + r2 * r2 * r2);
}
