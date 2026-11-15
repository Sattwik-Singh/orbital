import type { BodyInit, Vec3 } from './types';

/**
 * Two-body (Kepler) problem: the one gravitational system with a closed-form
 * solution. Used as the analytic reference that the numerical integrators are
 * validated against, and to convert published orbital elements into
 * position/velocity initial conditions.
 */

export interface OrbitalElements {
  /** Semi-major axis. */
  a: number;
  /** Eccentricity, 0 ≤ e < 1. */
  e: number;
  /** Inclination (rad). */
  i: number;
  /** Longitude of ascending node Ω (rad). */
  Omega: number;
  /** Argument of periapsis ω (rad). */
  omega: number;
  /** Mean anomaly M (rad). */
  M: number;
}

const TWO_PI = 2 * Math.PI;

/** Wrap an angle into (-π, π]. */
export function wrapAngle(x: number): number {
  let y = x % TWO_PI;
  if (y > Math.PI) y -= TWO_PI;
  if (y <= -Math.PI) y += TWO_PI;
  return y;
}

/**
 * Solve Kepler's equation M = E - e sin E for the eccentric anomaly E
 * (elliptic case) by Newton–Raphson. Converges quadratically; the starting
 * guess E0 = M + e sin M is safe for all e < 1 used here.
 */
export function solveKepler(M: number, e: number, tol = 1e-15): number {
  const m = wrapAngle(M);
  let E = e < 0.8 ? m + e * Math.sin(m) : Math.PI * Math.sign(m || 1);
  for (let k = 0; k < 60; k++) {
    const f = E - e * Math.sin(E) - m;
    const dE = f / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < tol) break;
  }
  return E;
}

/** Relative position and velocity in the orbital (perifocal) plane. */
export function perifocalState(a: number, e: number, M: number, mu: number) {
  const E = solveKepler(M, e);
  const cosE = Math.cos(E), sinE = Math.sin(E);
  const b = Math.sqrt(1 - e * e);
  const r = a * (1 - e * cosE);
  const f = Math.sqrt(mu * a) / r;
  return { x: a * (cosE - e), y: a * b * sinE, vx: -f * sinE, vy: f * b * cosE, r };
}

/** Orbital elements → relative position and velocity (3D). */
export function elementsToState(el: OrbitalElements, mu: number): { r: Vec3; v: Vec3 } {
  const p = perifocalState(el.a, el.e, el.M, mu);
  const cO = Math.cos(el.Omega), sO = Math.sin(el.Omega);
  const cw = Math.cos(el.omega), sw = Math.sin(el.omega);
  const ci = Math.cos(el.i), si = Math.sin(el.i);
  // Rotation R = Rz(Ω) Rx(i) Rz(ω): columns are the perifocal x and y axes.
  const Px = cO * cw - sO * sw * ci, Py = sO * cw + cO * sw * ci, Pz = sw * si;
  const Qx = -cO * sw - sO * cw * ci, Qy = -sO * sw + cO * cw * ci, Qz = cw * si;
  return {
    r: [p.x * Px + p.y * Qx, p.x * Py + p.y * Qy, p.x * Pz + p.y * Qz],
    v: [p.vx * Px + p.vy * Qx, p.vx * Py + p.vy * Qy, p.vx * Pz + p.vy * Qz],
  };
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/**
 * Relative position and velocity → orbital elements (bound orbits).
 * For near-equatorial orbits Ω is set to 0 and ω measured from the x axis;
 * for near-circular orbits ω is set to 0 — the usual conventions where the
 * classical elements are degenerate.
 */
export function stateToElements(r: Vec3, v: Vec3, mu: number): OrbitalElements {
  const rn = len(r);
  const h = cross(r, v);
  const hn = len(h);
  const vxh = cross(v, h);
  const ev: Vec3 = [vxh[0] / mu - r[0] / rn, vxh[1] / mu - r[1] / rn, vxh[2] / mu - r[2] / rn];
  const e = len(ev);
  const a = 1 / (2 / rn - dot(v, v) / mu);
  // atan2 form: well-conditioned near i = 0, where acos loses half its digits.
  const i = Math.atan2(Math.hypot(h[0], h[1]), h[2]);
  const hHat: Vec3 = [h[0] / hn, h[1] / hn, h[2] / hn];

  let nHat: Vec3 = [-h[1], h[0], 0];
  const nn = len(nHat);
  let Omega = 0;
  if (nn > 1e-12 * hn) {
    nHat = [nHat[0] / nn, nHat[1] / nn, 0];
    Omega = Math.atan2(nHat[1], nHat[0]);
  } else {
    nHat = [1, 0, 0];
  }

  let omega = 0;
  let eHat: Vec3 = nHat;
  if (e > 1e-12) {
    eHat = [ev[0] / e, ev[1] / e, ev[2] / e];
    omega = Math.atan2(dot(cross(nHat, eHat), hHat), dot(nHat, eHat));
  }
  const rHat: Vec3 = [r[0] / rn, r[1] / rn, r[2] / rn];
  const nu = Math.atan2(dot(cross(eHat, rHat), hHat), dot(eHat, rHat));
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  const M = E - e * Math.sin(E);
  return { a, e, i, Omega, omega, M };
}

/** Orbital period T = 2π sqrt(a³/μ) (Kepler's third law). */
export function orbitalPeriod(a: number, mu: number): number {
  return TWO_PI * Math.sqrt((a * a * a) / mu);
}

/**
 * Two bodies on a Kepler orbit with relative semi-major axis `a` and
 * eccentricity `e`, in the xy-plane, starting at periapsis, in the
 * centre-of-mass frame.
 */
export function twoBodyInitialConditions(m1: number, m2: number, a: number, e: number, G = 1): BodyInit[] {
  const M = m1 + m2;
  const mu = G * M;
  const rp = a * (1 - e);
  const vp = Math.sqrt((mu * (1 + e)) / (a * (1 - e)));
  return [
    { mass: m1, pos: [(-m2 / M) * rp, 0, 0], vel: [0, (-m2 / M) * vp, 0] },
    { mass: m2, pos: [(m1 / M) * rp, 0, 0], vel: [0, (m1 / M) * vp, 0] },
  ];
}

/**
 * Exact relative position r2 - r1 at time t for the orbit produced by
 * twoBodyInitialConditions (periapsis on +x at t = 0).
 */
export function twoBodyAnalyticRelative(a: number, e: number, mu: number, t: number): Vec3 {
  const n = Math.sqrt(mu / (a * a * a));
  const p = perifocalState(a, e, n * t, mu);
  return [p.x, p.y, 0];
}
