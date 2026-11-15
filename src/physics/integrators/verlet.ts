import type { SystemState } from '../types';
import type { Integrator } from './types';
import { computeAccelerations } from '../gravity';

/**
 * Velocity Verlet in kick–drift–kick form:
 *
 *   v_{n+1/2} = v_n + (Δt/2) a(x_n)
 *   x_{n+1}   = x_n + Δt v_{n+1/2}
 *   v_{n+1}   = v_{n+1/2} + (Δt/2) a(x_{n+1})
 *
 * Second order, time-reversible and symplectic. It does not conserve the true
 * energy H, but it exactly conserves a nearby "shadow" Hamiltonian
 * H̃ = H + O(Δt²), which is why its energy error oscillates and stays bounded
 * instead of drifting. One new force evaluation per step: a(x_{n+1}) is kept
 * in `s.acc` and reused as a(x_n) of the next step.
 *
 * Precondition: `s.acc` is current for `s.pos` (createSystem guarantees this;
 * call computeAccelerations after editing positions or masses by hand).
 */
export function createVerlet(): Integrator {
  return {
    name: 'verlet',
    label: 'Velocity Verlet',
    order: 2,
    symplectic: true,
    forceEvalsPerStep: 1,
    leavesAccCurrent: true,
    step(s: SystemState, dt: number): void {
      const { pos, vel, acc } = s;
      const m = 3 * s.n;
      const h = 0.5 * dt;
      for (let k = 0; k < m; k++) {
        vel[k] += h * acc[k];
        pos[k] += dt * vel[k];
      }
      computeAccelerations(s);
      for (let k = 0; k < m; k++) vel[k] += h * acc[k];
      s.t += dt;
    },
  };
}
