import { describe, expect, it } from 'vitest';
import {
  createSystem, cloneSystem, createIntegrator, computeDiagnostics, twoBodyInitialConditions,
  twoBodyAnalyticRelative, linearMomentum, orbitalPeriod, norm3, type IntegratorName,
} from '../../src/physics';
import { keplerConvergence, energyDrift, slope } from '../../src/lab/convergence';

const NAMES: IntegratorName[] = ['verlet', 'rk4'];
const maxAbs = (a: Float64Array, lo: number, hi: number) => {
  let m = 0;
  for (let i = Math.floor(lo * a.length); i < Math.floor(hi * a.length); i++) m = Math.max(m, Math.abs(a[i]));
  return m;
};

describe('T7 — circular two-body orbit closes after one period', () => {
  for (const name of NAMES) {
    it(name, () => {
      const s = createSystem(twoBodyInitialConditions(0.7, 0.3, 1, 0));
      const s0 = cloneSystem(s);
      const T = orbitalPeriod(1, 1);
      const integ = createIntegrator(name);
      for (let k = 0; k < 1000; k++) integ.step(s, T / 1000);
      let err = 0;
      for (let k = 0; k < 6; k++) err = Math.max(err, Math.abs(s.pos[k] - s0.pos[k]));
      expect(err).toBeLessThan(1e-4);
    });
  }
});

describe('T8 — eccentric orbit (e = 0.5) tracks the analytic Kepler solution over 10 periods', () => {
  const run = (name: IntegratorName) => {
    const a = 1, e = 0.5, mu = 1;
    const T = orbitalPeriod(a, mu);
    const steps = 2000 * 10, dt = (10 * T) / steps;
    const s = createSystem(twoBodyInitialConditions(0.6, 0.4, a, e));
    const integ = createIntegrator(name);
    let worst = 0;
    for (let k = 1; k <= steps; k++) {
      integ.step(s, dt);
      const ex = twoBodyAnalyticRelative(a, e, mu, k * dt);
      worst = Math.max(worst, Math.hypot(s.pos[3] - s.pos[0] - ex[0], s.pos[4] - s.pos[1] - ex[1]));
    }
    return worst;
  };
  it('errors are small and RK4 beats Verlet at equal dt', () => {
    const v = run('verlet'), r = run('rk4');
    // Measured: Verlet ≈ 2e-3 (phase error grows linearly with time), RK4 ≈ 1e-7.
    expect(v).toBeLessThan(1e-2);
    expect(r).toBeLessThan(1e-5);
    expect(r).toBeLessThan(v / 100);
  });
});

describe('T9 — convergence order against the exact solution', () => {
  it('velocity Verlet is second order', () => {
    const r = keplerConvergence('verlet', { levels: 6 });
    expect(r.fittedOrder).toBeGreaterThan(1.85);
    expect(r.fittedOrder).toBeLessThan(2.15);
  });
  it('RK4 is fourth order', () => {
    const r = keplerConvergence('rk4', { levels: 6 });
    expect(r.fittedOrder).toBeGreaterThan(3.7);
    expect(r.fittedOrder).toBeLessThan(4.3);
  });
  it('halving dt cuts the error by ≈4 (Verlet) and ≈16 (RK4)', () => {
    const v = keplerConvergence('verlet', { levels: 4 }).points;
    const r = keplerConvergence('rk4', { levels: 4 }).points;
    expect(v[2].error / v[3].error).toBeGreaterThan(3.8);
    expect(v[2].error / v[3].error).toBeLessThan(4.2);
    expect(r[2].error / r[3].error).toBeGreaterThan(14);
    expect(r[2].error / r[3].error).toBeLessThan(18);
  });
});

describe('T10/T12 — long-term conservation at equal work (1000 orbits, e = 0.5)', () => {
  const verlet = energyDrift('verlet', { periods: 1000, evalsPerPeriod: 400 });
  const rk4 = energyDrift('rk4', { periods: 1000, evalsPerPeriod: 400 });

  it('both integrators did the same number of force evaluations', () => {
    expect(verlet.forceEvals).toBe(rk4.forceEvals);
    expect(rk4.dt / verlet.dt).toBeCloseTo(4, 12);
  });
  it('Verlet: energy error is bounded (no secular growth)', () => {
    const early = maxAbs(verlet.dE, 0, 0.1), late = maxAbs(verlet.dE, 0.9, 1);
    expect(late).toBeLessThan(1.5 * early);
  });
  it('RK4: energy error drifts secularly', () => {
    const early = maxAbs(rk4.dE, 0, 0.1), late = maxAbs(rk4.dE, 0.9, 1);
    expect(late).toBeGreaterThan(5 * early);
    // monotone energy loss: a clearly negative linear trend
    expect(slope(Array.from(rk4.t), Array.from(rk4.dE))).toBeLessThan(0);
    // and ends up worse than Verlet despite its higher order
    expect(late).toBeGreaterThan(10 * maxAbs(verlet.dE, 0.9, 1));
  });
  it('Verlet conserves angular momentum to round-off; RK4 does not', () => {
    expect(maxAbs(verlet.dL, 0, 1)).toBeLessThan(1e-11);
    expect(maxAbs(rk4.dL, 0, 1)).toBeGreaterThan(1e-6);
  });
});

describe('T11 — linear momentum is conserved to round-off by both integrators', () => {
  for (const name of NAMES) {
    it(name, () => {
      const s = createSystem([
        { mass: 1, pos: [0, 0, 0], vel: [0.1, 0.2, 0] },
        { mass: 2, pos: [1.5, 0, 0.3], vel: [0, -0.4, 0.1] },
        { mass: 0.5, pos: [-1, 1, 0], vel: [0.3, 0, -0.2] },
      ]);
      const p0 = linearMomentum(s);
      const integ = createIntegrator(name);
      for (let k = 0; k < 5000; k++) integ.step(s, 0.002);
      const p = linearMomentum(s);
      const drift = Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]);
      expect(drift / norm3(p0)).toBeLessThan(1e-12);
    });
  }
});

describe('T13 — time reversibility', () => {
  const roundTrip = (name: IntegratorName) => {
    const s = createSystem(twoBodyInitialConditions(0.6, 0.4, 1, 0.5));
    const s0 = cloneSystem(s);
    const integ = createIntegrator(name);
    for (let k = 0; k < 2000; k++) integ.step(s, 0.01);
    for (let k = 0; k < 2000; k++) integ.step(s, -0.01);
    let err = 0;
    for (let k = 0; k < 6; k++) err = Math.max(err, Math.abs(s.pos[k] - s0.pos[k]), Math.abs(s.vel[k] - s0.vel[k]));
    return err;
  };
  it('Verlet retraces its path to round-off; RK4 measurably does not', () => {
    const v = roundTrip('verlet'), r = roundTrip('rk4');
    expect(v).toBeLessThan(1e-10);
    expect(r).toBeGreaterThan(1e3 * v);
  });
});

describe('timestep stability — Verlet energy error scales as dt²', () => {
  it('max |δE| drops ≈4× when dt halves', () => {
    const errs = [200, 400, 800].map((n) => {
      const s = createSystem(twoBodyInitialConditions(0.6, 0.4, 1, 0.5));
      const d0 = computeDiagnostics(s);
      const integ = createIntegrator('verlet');
      const dt = orbitalPeriod(1, 1) / n;
      let m = 0;
      for (let k = 0; k < n * 5; k++) {
        integ.step(s, dt);
        m = Math.max(m, Math.abs(computeDiagnostics(s).energy - d0.energy) / Math.abs(d0.energy));
      }
      return m;
    });
    expect(errs[0] / errs[1]).toBeGreaterThan(3.5);
    expect(errs[0] / errs[1]).toBeLessThan(4.5);
    expect(errs[1] / errs[2]).toBeGreaterThan(3.5);
    expect(errs[1] / errs[2]).toBeLessThan(4.5);
  });
});
