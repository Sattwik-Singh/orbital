import { describe, expect, it } from 'vitest';
import {
  createSystem, cloneSystem, computeAccelerations, potentialEnergy, computeDiagnostics,
  kineticEnergy, linearMomentum, angularMomentum, energyScale, type BodyInit,
} from '../../src/physics';
import { mulberry32 } from '../helpers';

function randomBodies(n: number, seed: number): BodyInit[] {
  const r = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    mass: 0.1 + r() * 5,
    pos: [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2] as [number, number, number],
    vel: [r() - 0.5, r() - 0.5, r() - 0.5] as [number, number, number],
  }));
}

describe('T1 — two-body force', () => {
  it('matches F = G m1 m2 / r² along the separation', () => {
    const s = createSystem([
      { mass: 1, pos: [0, 0, 0], vel: [0, 0, 0] },
      { mass: 2, pos: [2, 0, 0], vel: [0, 0, 0] },
    ]);
    // |F| = 1·2/4 = 0.5 → a1 = +0.5, a2 = -0.25 along x
    expect(s.acc[0]).toBeCloseTo(0.5, 14);
    expect(s.acc[3]).toBeCloseTo(-0.25, 14);
    expect(s.mass[0] * s.acc[0]).toBeCloseTo(0.5, 14);
    expect([s.acc[1], s.acc[2], s.acc[4], s.acc[5]]).toEqual([0, 0, 0, 0]);
  });

  it('scales with G and is direction-correct in 3D', () => {
    const s = createSystem([
      { mass: 3, pos: [1, 2, 3], vel: [0, 0, 0] },
      { mass: 5, pos: [4, 6, 15], vel: [0, 0, 0] },
    ], { G: 2 });
    const d = [3, 4, 12], r = 13; // 3-4-12-13 quadruple
    for (let k = 0; k < 3; k++) {
      expect(s.acc[k]).toBeCloseTo((2 * 5 * d[k]) / r ** 3, 14);
      expect(s.acc[3 + k]).toBeCloseTo((-2 * 3 * d[k]) / r ** 3, 14);
    }
  });
});

describe("T2 — Newton's third law", () => {
  it('net force vanishes for a random 10-body system', () => {
    const s = createSystem(randomBodies(10, 42));
    const net = [0, 0, 0];
    let mag = 0;
    for (let i = 0; i < s.n; i++) {
      for (let k = 0; k < 3; k++) net[k] += s.mass[i] * s.acc[3 * i + k];
      mag += s.mass[i] * Math.hypot(s.acc[3 * i], s.acc[3 * i + 1], s.acc[3 * i + 2]);
    }
    expect(Math.hypot(net[0], net[1], net[2]) / mag).toBeLessThan(1e-13);
  });
});

describe('T3 — analytic accelerations', () => {
  it('test particle feels GM/r² toward a point mass', () => {
    const s = createSystem([
      { mass: 7, pos: [0, 0, 0], vel: [0, 0, 0] },
      { mass: 1e-12, pos: [0, 3, 0], vel: [0, 0, 0] },
    ]);
    expect(s.acc[4]).toBeCloseTo(-7 / 9, 14);
  });
  it('vanishes at the midpoint of two equal masses', () => {
    const s = createSystem([
      { mass: 2, pos: [-1, 0, 0], vel: [0, 0, 0] },
      { mass: 2, pos: [1, 0, 0], vel: [0, 0, 0] },
      { mass: 1e-9, pos: [0, 0, 0], vel: [0, 0, 0] },
    ]);
    expect(Math.abs(s.acc[6])).toBeLessThan(1e-15);
  });
});

describe('T4 — force is the negative gradient of the potential', () => {
  for (const softening of [0, 0.3]) {
    it(`holds with softening ε = ${softening}`, () => {
      const s = createSystem(randomBodies(6, 7), { softening });
      const h = 1e-5;
      let worst = 0;
      for (let k = 0; k < 3 * s.n; k++) {
        const p = cloneSystem(s), m = cloneSystem(s);
        p.pos[k] += h; m.pos[k] -= h;
        const grad = (potentialEnergy(p) - potentialEnergy(m)) / (2 * h);
        const force = s.mass[Math.floor(k / 3)] * s.acc[k];
        worst = Math.max(worst, Math.abs(force + grad) / (Math.abs(force) + 1e-12));
      }
      expect(worst).toBeLessThan(1e-6);
    });
  }
});

describe('T5 — diagnostics against a hand-computed configuration', () => {
  const s = createSystem([
    { mass: 1, pos: [0, 0, 0], vel: [1, 0, 0] },
    { mass: 2, pos: [3, 0, 0], vel: [0, 1, 0] },
    { mass: 3, pos: [0, 4, 0], vel: [0, 0, 1] },
  ]);
  it('kinetic, potential, total', () => {
    expect(kineticEnergy(s)).toBeCloseTo(0.5 + 1 + 1.5, 14);
    // pairs: (1,2) r=3 → 2/3; (1,3) r=4 → 3/4; (2,3) r=5 → 6/5
    expect(potentialEnergy(s)).toBeCloseTo(-(2 / 3 + 3 / 4 + 6 / 5), 14);
    const d = computeDiagnostics(s);
    expect(d.energy).toBeCloseTo(3 - (2 / 3 + 3 / 4 + 6 / 5), 14);
  });
  it('linear and angular momentum', () => {
    expect(linearMomentum(s)).toEqual([1, 2, 3]);
    // L = 0 + (3,0,0)×(0,2,0) + (0,4,0)×(0,0,3) = (0,0,6) + (12,0,0)
    expect(angularMomentum(s)).toEqual([12, 0, 6]);
  });
  it('centre of mass', () => {
    const c = computeDiagnostics(s).centerOfMass;
    expect(c[0]).toBeCloseTo(1, 14);
    expect(c[1]).toBeCloseTo(2, 14);
  });
});

describe('T6 — singularity handling', () => {
  it('coincident bodies give a finite (zero) pair force, softened or not', () => {
    for (const softening of [0, 0.01]) {
      const s = createSystem([
        { mass: 1, pos: [1, 1, 1], vel: [0, 0, 0] },
        { mass: 1, pos: [1, 1, 1], vel: [0, 0, 0] },
      ], { softening });
      computeAccelerations(s);
      expect(Array.from(s.acc).every((a) => a === 0)).toBe(true);
      expect(Number.isFinite(potentialEnergy(s))).toBe(true);
    }
  });
  it('softening caps the force at close range', () => {
    const mk = (d: number) => createSystem([
      { mass: 1, pos: [0, 0, 0], vel: [0, 0, 0] },
      { mass: 1, pos: [d, 0, 0], vel: [0, 0, 0] },
    ], { softening: 0.1 });
    // softened force peaks at d = ε/√2 with value 2/(3√3 ε²)
    const peak = 2 / (3 * Math.sqrt(3) * 0.01);
    for (const d of [1e-6, 1e-3, 0.05, 0.0707, 0.2]) expect(mk(d).acc[0]).toBeLessThanOrEqual(peak * (1 + 1e-9));
  });
});

describe('T23 — energy error scale near E = 0', () => {
  it('uses |E0| for clearly bound systems', () => {
    expect(energyScale(1, -3)).toBe(2);
  });
  it('falls back to T0 + |U0| for near-parabolic systems', () => {
    expect(energyScale(1, -1)).toBe(2);
    expect(energyScale(1, -1.001)).toBeCloseTo(2.001, 12);
    expect(Number.isFinite(1e-3 / energyScale(1, -1))).toBe(true);
  });
});
