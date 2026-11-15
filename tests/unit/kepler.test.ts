import { describe, expect, it } from 'vitest';
import {
  solveKepler, elementsToState, stateToElements, wrapAngle, twoBodyInitialConditions,
  createSystem, computeDiagnostics, orbitalPeriod,
} from '../../src/physics';

describe('Kepler equation', () => {
  it('satisfies M = E - e sin E across eccentricities', () => {
    for (const e of [0, 0.1, 0.5, 0.9, 0.99]) {
      for (let M = -3.1; M <= 3.1; M += 0.37) {
        const E = solveKepler(M, e);
        expect(Math.abs(wrapAngle(E - e * Math.sin(E) - M))).toBeLessThan(1e-13);
      }
    }
  });
});

describe('T24 — elements ↔ state round trip', () => {
  it('recovers the elements', () => {
    const el = { a: 1.7, e: 0.31, i: 0.4, Omega: 1.1, omega: -0.7, M: 2.2 };
    const { r, v } = elementsToState(el, 1.3);
    const back = stateToElements(r, v, 1.3);
    expect(back.a).toBeCloseTo(el.a, 12);
    expect(back.e).toBeCloseTo(el.e, 12);
    expect(back.i).toBeCloseTo(el.i, 12);
    expect(wrapAngle(back.Omega - el.Omega)).toBeCloseTo(0, 12);
    expect(wrapAngle(back.omega - el.omega)).toBeCloseTo(0, 12);
    expect(wrapAngle(back.M - el.M)).toBeCloseTo(0, 12);
  });
});

describe('two-body initial conditions', () => {
  it('are in the centre-of-mass frame with the textbook energy -G m1 m2 / 2a', () => {
    const s = createSystem(twoBodyInitialConditions(0.6, 0.4, 2, 0.5));
    const d = computeDiagnostics(s);
    expect(Math.hypot(...d.momentum)).toBeLessThan(1e-15);
    expect(Math.hypot(...d.centerOfMass)).toBeLessThan(1e-15);
    expect(d.energy).toBeCloseTo(-(0.6 * 0.4) / (2 * 2), 14);
    expect(orbitalPeriod(2, 1)).toBeCloseTo(2 * Math.PI * Math.sqrt(8), 14);
  });
});
