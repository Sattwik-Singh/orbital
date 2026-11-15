import type { SystemState } from '../types';

export type IntegratorName = 'verlet' | 'rk4';

export interface Integrator {
  readonly name: IntegratorName;
  readonly label: string;
  /** Order of global accuracy: error ∝ Δt^order. */
  readonly order: number;
  /** Whether the map preserves the symplectic structure of phase space. */
  readonly symplectic: boolean;
  /** Force evaluations per step — the honest unit of computational work. */
  readonly forceEvalsPerStep: number;
  /** Whether `s.acc` equals a(s.pos) after a step. */
  readonly leavesAccCurrent: boolean;
  /** Advance the state by one step of size dt (dt may be negative). */
  step(s: SystemState, dt: number): void;
}
