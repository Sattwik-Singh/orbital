import type { SystemState, Vec3 } from './types';
import { potentialEnergy } from './gravity';

export interface Diagnostics {
  t: number;
  kinetic: number;
  potential: number;
  energy: number;
  momentum: Vec3;
  angularMomentum: Vec3;
  centerOfMass: Vec3;
}

/** T = Σ ½ m |v|² */
export function kineticEnergy(s: SystemState): number {
  let T = 0;
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    T += 0.5 * s.mass[i] * (s.vel[k] ** 2 + s.vel[k + 1] ** 2 + s.vel[k + 2] ** 2);
  }
  return T;
}

/** P = Σ m v */
export function linearMomentum(s: SystemState): Vec3 {
  const p: Vec3 = [0, 0, 0];
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    p[0] += s.mass[i] * s.vel[k];
    p[1] += s.mass[i] * s.vel[k + 1];
    p[2] += s.mass[i] * s.vel[k + 2];
  }
  return p;
}

/** L = Σ r × (m v), about the origin. */
export function angularMomentum(s: SystemState): Vec3 {
  const L: Vec3 = [0, 0, 0];
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    const m = s.mass[i];
    const x = s.pos[k], y = s.pos[k + 1], z = s.pos[k + 2];
    const vx = s.vel[k], vy = s.vel[k + 1], vz = s.vel[k + 2];
    L[0] += m * (y * vz - z * vy);
    L[1] += m * (z * vx - x * vz);
    L[2] += m * (x * vy - y * vx);
  }
  return L;
}

export function centerOfMass(s: SystemState): Vec3 {
  const c: Vec3 = [0, 0, 0];
  let M = 0;
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    M += s.mass[i];
    c[0] += s.mass[i] * s.pos[k];
    c[1] += s.mass[i] * s.pos[k + 1];
    c[2] += s.mass[i] * s.pos[k + 2];
  }
  if (M > 0) { c[0] /= M; c[1] /= M; c[2] /= M; }
  return c;
}

export function computeDiagnostics(s: SystemState): Diagnostics {
  const kinetic = kineticEnergy(s);
  const potential = potentialEnergy(s);
  return {
    t: s.t,
    kinetic,
    potential,
    energy: kinetic + potential,
    momentum: linearMomentum(s),
    angularMomentum: angularMomentum(s),
    centerOfMass: centerOfMass(s),
  };
}

export const norm3 = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);

/**
 * Reference scales against which conservation errors are reported.
 *
 * Energy: |E0| normally; but when the system is nearly parabolic (E0 ≈ 0,
 * e.g. a body launched at escape speed) dividing by E0 would blow up, so we
 * fall back to T0 + |U0|, the natural magnitude of energy in the system.
 *
 * Momentum: Σ m|v| — the momentum "available"; P itself is typically 0 in
 * the centre-of-mass frame. Angular momentum: Σ m |r||v| likewise.
 */
export interface ConservationScales {
  energy: number;
  momentum: number;
  angularMomentum: number;
}

export const ENERGY_SCALE_THRESHOLD = 1e-2;

export function energyScale(kinetic0: number, potential0: number): number {
  const mag = kinetic0 + Math.abs(potential0);
  const e0 = Math.abs(kinetic0 + potential0);
  if (mag === 0) return 1;
  return e0 >= ENERGY_SCALE_THRESHOLD * mag ? e0 : mag;
}

export function conservationScales(s: SystemState): ConservationScales {
  const T = kineticEnergy(s);
  const U = potentialEnergy(s);
  let p = 0, l = 0;
  for (let i = 0; i < s.n; i++) {
    const k = 3 * i;
    const v = Math.hypot(s.vel[k], s.vel[k + 1], s.vel[k + 2]);
    const r = Math.hypot(s.pos[k], s.pos[k + 1], s.pos[k + 2]);
    p += s.mass[i] * v;
    l += s.mass[i] * r * v;
  }
  return { energy: energyScale(T, U), momentum: p || 1, angularMomentum: l || 1 };
}
