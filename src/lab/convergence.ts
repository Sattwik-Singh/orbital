/**
 * Numerical-methods experiments on the integrators. Shared verbatim by the
 * automated science tests, the CLI study script that produces the README
 * figures, and the in-app Integrator Lab (inside a Web Worker) — so the plots
 * a user sees are produced by exactly the code the tests verify.
 */
import {
  createIntegrator, createSystem, cloneSystem, computeDiagnostics, computeAccelerations, energyScale,
  twoBodyInitialConditions, twoBodyAnalyticRelative, angularMomentum, norm3,
  type IntegratorName, type SystemState, type BodyInit,
} from '../physics';

export type LabProblem = 'kepler' | 'figure8';

export interface ConvergencePoint {
  dt: number;
  steps: number;
  /** Total force evaluations: the fair measure of work. */
  forceEvals: number;
  /** Global position error at the final time. */
  error: number;
  /** Max |δE| over the run. */
  maxEnergyError: number;
}

export interface ConvergenceResult {
  integrator: IntegratorName;
  problem: LabProblem;
  points: ConvergencePoint[];
  /** Least-squares slope of log(error) vs log(dt) over the asymptotic regime. */
  fittedOrder: number;
  /** Indices of the points used in the fit. */
  fitRange: [number, number];
}

/** Figure-eight choreography — Chenciner & Montgomery (2000); values after Simó. */
export const FIGURE8_PERIOD = 6.32591398;
export function figureEightBodies(): BodyInit[] {
  const x = 0.97000436, y = -0.24308753;
  const vx = -0.93240737, vy = -0.86473146;
  return [
    { mass: 1, pos: [x, y, 0], vel: [-vx / 2, -vy / 2, 0] },
    { mass: 1, pos: [-x, -y, 0], vel: [-vx / 2, -vy / 2, 0] },
    { mass: 1, pos: [0, 0, 0], vel: [vx, vy, 0] },
  ];
}

export function integrate(s: SystemState, name: IntegratorName, dt: number, steps: number): void {
  const integ = createIntegrator(name);
  for (let k = 0; k < steps; k++) integ.step(s, dt);
}

/** Least-squares slope of y against x. */
export function slope(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxy / sxx;
}

/**
 * Fit the convergence order using only the asymptotic regime: discard points
 * whose error has hit the round-off floor (where halving dt no longer helps).
 */
export function fitOrder(points: ConvergencePoint[], floor = 1e-11): { order: number; range: [number, number] } {
  let last = points.length - 1;
  while (last > 1 && points[last].error < floor) last--;
  const first = 0;
  const used = points.slice(first, last + 1);
  return {
    order: slope(used.map((p) => Math.log(p.dt)), used.map((p) => Math.log(p.error))),
    range: [first, last],
  };
}

export interface KeplerStudyOptions {
  e?: number;
  /** Final time in orbital periods. */
  periods?: number;
  /** Steps per period at the coarsest level. */
  baseStepsPerPeriod?: number;
  levels?: number;
}

/**
 * Convergence against the exact Kepler solution: integrate an eccentric
 * two-body orbit to a fixed final time with dt halved at every level, and
 * measure the error in the relative position vector.
 */
export function keplerConvergence(name: IntegratorName, opts: KeplerStudyOptions = {}): ConvergenceResult {
  const e = opts.e ?? 0.5;
  const periods = opts.periods ?? 1.3;
  const base = opts.baseStepsPerPeriod ?? 200;
  const levels = opts.levels ?? 6;
  const a = 1, m1 = 0.6, m2 = 0.4, mu = m1 + m2;
  const tf = periods * 2 * Math.PI * Math.sqrt((a * a * a) / mu);
  const evals = createIntegrator(name).forceEvalsPerStep;
  const exact = twoBodyAnalyticRelative(a, e, mu, tf);
  const points: ConvergencePoint[] = [];

  for (let l = 0; l < levels; l++) {
    const steps = Math.round(base * periods) * 2 ** l;
    const dt = tf / steps;
    const s = createSystem(twoBodyInitialConditions(m1, m2, a, e));
    const d0 = computeDiagnostics(s);
    const scale = energyScale(d0.kinetic, d0.potential);
    const integ = createIntegrator(name);
    let maxE = 0;
    const check = Math.max(1, Math.floor(steps / 400));
    for (let k = 0; k < steps; k++) {
      integ.step(s, dt);
      if (k % check === 0) {
        const d = computeDiagnostics(s);
        maxE = Math.max(maxE, Math.abs(d.energy - d0.energy) / scale);
      }
    }
    const error = Math.hypot(
      s.pos[3] - s.pos[0] - exact[0], s.pos[4] - s.pos[1] - exact[1], s.pos[5] - s.pos[2] - exact[2],
    );
    points.push({ dt, steps, forceEvals: steps * evals, error, maxEnergyError: maxE });
  }
  const fit = fitOrder(points);
  return { integrator: name, problem: 'kepler', points, fittedOrder: fit.order, fitRange: fit.range };
}

/**
 * Self-convergence on the figure-eight three-body orbit, which has no
 * closed-form solution: the reference is a much finer RK4 run, so this
 * measures convergence towards the true solution of the ODE, assuming the
 * reference error is negligible (it is ~10⁴ times smaller than the finest
 * level tested).
 */
export function figureEightConvergence(name: IntegratorName, levels = 6, base = 400): ConvergenceResult {
  const tf = FIGURE8_PERIOD;
  const ref = createSystem(figureEightBodies());
  integrate(ref, 'rk4', tf / (base * 2 ** (levels + 2)), base * 2 ** (levels + 2));
  const evals = createIntegrator(name).forceEvalsPerStep;
  const points: ConvergencePoint[] = [];
  for (let l = 0; l < levels; l++) {
    const steps = base * 2 ** l;
    const dt = tf / steps;
    const s = createSystem(figureEightBodies());
    const d0 = computeDiagnostics(s);
    integrate(s, name, dt, steps);
    const d = computeDiagnostics(s);
    let err2 = 0;
    for (let k = 0; k < 9; k++) err2 += (s.pos[k] - ref.pos[k]) ** 2;
    points.push({
      dt, steps, forceEvals: steps * evals, error: Math.sqrt(err2),
      maxEnergyError: Math.abs(d.energy - d0.energy) / energyScale(d0.kinetic, d0.potential),
    });
  }
  const fit = fitOrder(points);
  return { integrator: name, problem: 'figure8', points, fittedOrder: fit.order, fitRange: fit.range };
}

export interface DriftSeries {
  integrator: IntegratorName;
  dt: number;
  forceEvals: number;
  /** Time in orbital periods. */
  t: Float64Array;
  /** Relative energy error δE(t). */
  dE: Float64Array;
  /** Relative angular momentum error. */
  dL: Float64Array;
}

export interface DriftOptions {
  e?: number;
  periods?: number;
  /** Force evaluations per period, the same budget for both integrators. */
  evalsPerPeriod?: number;
  samples?: number;
}

/**
 * Long-horizon conservation at EQUAL WORK: both integrators get the same
 * number of force evaluations per orbit, so RK4 takes steps four times
 * longer than Verlet's.
 */
export function energyDrift(name: IntegratorName, opts: DriftOptions = {}): DriftSeries {
  const e = opts.e ?? 0.5;
  const periods = opts.periods ?? 1000;
  const evalsPerPeriod = opts.evalsPerPeriod ?? 400;
  const samples = opts.samples ?? 1000;
  const a = 1, m1 = 0.6, m2 = 0.4, mu = m1 + m2;
  const T = 2 * Math.PI * Math.sqrt((a * a * a) / mu);
  const integ = createIntegrator(name);
  const stepsPerPeriod = Math.round(evalsPerPeriod / integ.forceEvalsPerStep);
  const dt = T / stepsPerPeriod;
  const total = stepsPerPeriod * periods;
  const every = Math.max(1, Math.floor(total / samples));

  const s = createSystem(twoBodyInitialConditions(m1, m2, a, e));
  const d0 = computeDiagnostics(s);
  const scale = energyScale(d0.kinetic, d0.potential);
  const L0 = norm3(d0.angularMomentum);
  const t: number[] = [], dE: number[] = [], dL: number[] = [];
  for (let k = 1; k <= total; k++) {
    integ.step(s, dt);
    if (k % every === 0) {
      const d = computeDiagnostics(s);
      t.push(s.t / T);
      dE.push((d.energy - d0.energy) / scale);
      dL.push((norm3(angularMomentum(s)) - L0) / L0);
    }
  }
  return {
    integrator: name, dt, forceEvals: total * integ.forceEvalsPerStep,
    t: Float64Array.from(t), dE: Float64Array.from(dE), dL: Float64Array.from(dL),
  };
}

/**
 * Sensitivity to initial conditions: integrate a system and a copy displaced
 * by `delta`, and record the phase-space separation over time.
 */
export function divergence(
  bodies: BodyInit[], delta: number, dt: number, steps: number, samples = 400,
  opts: { G?: number; softening?: number } = {},
): { t: Float64Array; sep: Float64Array } {
  const a = createSystem(bodies, opts);
  const b = cloneSystem(a);
  b.pos[0] += delta;
  const ia = createIntegrator('verlet'), ib = createIntegrator('verlet');
  // b.acc must match its displaced positions
  computeAccelerations(b); // b.acc must match its displaced positions
  const every = Math.max(1, Math.floor(steps / samples));
  const t: number[] = [], sep: number[] = [];
  for (let k = 1; k <= steps; k++) {
    ia.step(a, dt); ib.step(b, dt);
    if (k % every === 0) {
      let d2 = 0;
      for (let c = 0; c < 3 * a.n; c++) d2 += (a.pos[c] - b.pos[c]) ** 2;
      t.push(a.t); sep.push(Math.sqrt(d2));
    }
  }
  return { t: Float64Array.from(t), sep: Float64Array.from(sep) };
}
