import { describe, expect, it } from 'vitest';
import { createSystem, cloneSystem, createIntegrator, computeDiagnostics, norm3 } from '../../src/physics';
import { figureEightBodies, FIGURE8_PERIOD, integrate, divergence, figureEightConvergence } from '../../src/lab/convergence';

describe('Figure-eight choreography (Chenciner & Montgomery 2000)', () => {
  it('T14 — total linear and angular momentum vanish', () => {
    const d = computeDiagnostics(createSystem(figureEightBodies()));
    expect(norm3(d.momentum)).toBeLessThan(1e-15);
    expect(norm3(d.angularMomentum)).toBeLessThan(1e-15);
    expect(norm3(d.centerOfMass)).toBeLessThan(1e-15);
  });

  it('T15 — the orbit closes after one period (limited by the 8-digit published values)', () => {
    const s = createSystem(figureEightBodies());
    const s0 = cloneSystem(s);
    integrate(s, 'rk4', FIGURE8_PERIOD / 4000, 4000);
    let err = 0;
    for (let k = 0; k < 9; k++) err = Math.max(err, Math.abs(s.pos[k] - s0.pos[k]));
    // Measured ≈ 3e-8, independent of dt → set by the precision of the initial conditions.
    expect(err).toBeLessThan(1e-6);
  });

  it('T16 — choreography: after T/3 each body has moved onto the next one\'s starting point', () => {
    const s = createSystem(figureEightBodies());
    const s0 = cloneSystem(s);
    integrate(s, 'rk4', FIGURE8_PERIOD / 3 / 2000, 2000);
    // Find the cyclic shift σ with body i(T/3) = body σ(i)(0); it must be a 3-cycle.
    const dist = (i: number, j: number) =>
      Math.hypot(s.pos[3 * i] - s0.pos[3 * j], s.pos[3 * i + 1] - s0.pos[3 * j + 1], s.pos[3 * i + 2] - s0.pos[3 * j + 2]);
    const map = [0, 1, 2].map((i) => [0, 1, 2].reduce((best, j) => (dist(i, j) < dist(i, best) ? j : best), 0));
    expect(new Set(map).size).toBe(3);
    expect(map.every((j, i) => j !== i)).toBe(true);
    for (let i = 0; i < 3; i++) expect(dist(i, map[i])).toBeLessThan(1e-6);
  });

  it('T17 — measured stability: a 1e-6 perturbation stays small for 50 periods', () => {
    const steps = 50 * 2000;
    const { sep } = divergence(figureEightBodies(), 1e-6, FIGURE8_PERIOD / 2000, steps);
    const worst = Math.max(...sep);
    // A stable orbit lets perturbations grow at most polynomially (phase drift),
    // not exponentially. Measured: peaks at ≈ 9e-4 over 50 periods.
    expect(worst).toBeLessThan(1e-2);
  });

  it('energy error stays below 1e-5 for Verlet at T/2000 over 10 periods (measured ≈ 6e-6)', () => {
    const s = createSystem(figureEightBodies());
    const d0 = computeDiagnostics(s);
    const integ = createIntegrator('verlet');
    let worst = 0;
    for (let k = 0; k < 20000; k++) {
      integ.step(s, FIGURE8_PERIOD / 2000);
      if (k % 20 === 0) worst = Math.max(worst, Math.abs((computeDiagnostics(s).energy - d0.energy) / d0.energy));
    }
    expect(worst).toBeLessThan(1e-5);
  });

  it('self-convergence orders are 2 (Verlet) and 4 (RK4) on a three-body problem too', () => {
    const v = figureEightConvergence('verlet', 5);
    const r = figureEightConvergence('rk4', 5);
    expect(Math.abs(v.fittedOrder - 2)).toBeLessThan(0.15);
    expect(Math.abs(r.fittedOrder - 4)).toBeLessThan(0.35);
  });
});
