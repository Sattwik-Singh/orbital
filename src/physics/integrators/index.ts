import type { Integrator, IntegratorName } from './types';
import { createVerlet } from './verlet';
import { createRK4 } from './rk4';

export type { Integrator, IntegratorName } from './types';
export { createVerlet, createRK4 };

export function createIntegrator(name: IntegratorName): Integrator {
  return name === 'rk4' ? createRK4() : createVerlet();
}
