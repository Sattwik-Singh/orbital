/// <reference lib="webworker" />
import { energyDrift, figureEightConvergence, keplerConvergence, type ConvergenceResult, type DriftSeries, type LabProblem } from './convergence';

export interface LabRequest { id: number; problem: LabProblem; e: number; periods: number; evalsPerPeriod: number }
export interface LabResponse {
  id: number;
  convergence: { verlet: ConvergenceResult; rk4: ConvergenceResult };
  drift: { verlet: DriftSeries; rk4: DriftSeries };
  ms: number;
}

/**
 * The convergence study is a burst of ~10⁶ force evaluations. It runs here,
 * off the main thread, so the live simulation never stutters. The worker
 * imports the same physics modules the app and the tests use.
 */
self.onmessage = (ev: MessageEvent<LabRequest>) => {
  const { id, problem, e, periods, evalsPerPeriod } = ev.data;
  const t0 = performance.now();
  const convergence = problem === 'kepler'
    ? { verlet: keplerConvergence('verlet', { e, levels: 7 }), rk4: keplerConvergence('rk4', { e, levels: 7 }) }
    : { verlet: figureEightConvergence('verlet', 6), rk4: figureEightConvergence('rk4', 6) };
  const drift = {
    verlet: energyDrift('verlet', { e, periods, evalsPerPeriod, samples: 800 }),
    rk4: energyDrift('rk4', { e, periods, evalsPerPeriod, samples: 800 }),
  };
  const res: LabResponse = { id, convergence, drift, ms: performance.now() - t0 };
  (self as unknown as Worker).postMessage(res);
};
