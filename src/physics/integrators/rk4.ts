import type { SystemState } from '../types';
import type { Integrator } from './types';
import { accelerationsAt } from '../gravity';

/**
 * Classical fourth-order Runge–Kutta applied to the first-order system
 * d/dt (x, v) = (v, a(x)).
 *
 * Fourth order: far more accurate per step than Verlet. But it is neither
 * symplectic nor time-reversible, so no shadow Hamiltonian is conserved and
 * the energy error accumulates secularly (drifts) over long integrations.
 * Four force evaluations per step.
 */
export function createRK4(): Integrator {
  let cap = 0;
  let xt = new Float64Array(0);
  let k1v = xt, k2v = xt, k3v = xt, k4v = xt;
  let k2x = xt, k3x = xt, k4x = xt;

  const ensure = (m: number) => {
    if (m <= cap) return;
    cap = m;
    xt = new Float64Array(m);
    k1v = new Float64Array(m); k2v = new Float64Array(m);
    k3v = new Float64Array(m); k4v = new Float64Array(m);
    k2x = new Float64Array(m); k3x = new Float64Array(m); k4x = new Float64Array(m);
  };

  return {
    name: 'rk4',
    label: 'Runge–Kutta 4',
    order: 4,
    symplectic: false,
    forceEvalsPerStep: 4,
    leavesAccCurrent: false,
    step(s: SystemState, dt: number): void {
      const { n, mass, pos, vel, G, softening } = s;
      const m = 3 * n;
      ensure(m);
      const h = 0.5 * dt;

      // Stage 1: k1x = v, k1v = a(x)
      accelerationsAt(mass, pos, n, G, softening, k1v);
      // Stage 2
      for (let k = 0; k < m; k++) {
        xt[k] = pos[k] + h * vel[k];
        k2x[k] = vel[k] + h * k1v[k];
      }
      accelerationsAt(mass, xt, n, G, softening, k2v);
      // Stage 3
      for (let k = 0; k < m; k++) {
        xt[k] = pos[k] + h * k2x[k];
        k3x[k] = vel[k] + h * k2v[k];
      }
      accelerationsAt(mass, xt, n, G, softening, k3v);
      // Stage 4
      for (let k = 0; k < m; k++) {
        xt[k] = pos[k] + dt * k3x[k];
        k4x[k] = vel[k] + dt * k3v[k];
      }
      accelerationsAt(mass, xt, n, G, softening, k4v);

      const w = dt / 6;
      for (let k = 0; k < m; k++) {
        pos[k] += w * (vel[k] + 2 * k2x[k] + 2 * k3x[k] + k4x[k]);
        vel[k] += w * (k1v[k] + 2 * k2v[k] + 2 * k3v[k] + k4v[k]);
      }
      s.t += dt;
    },
  };
}
