import { SimulationRuntime } from '../simulation/runtime';

/**
 * The single live simulation. It lives outside React on purpose: the physics
 * state changes thousands of times per second and must never trigger a
 * re-render. Components read it imperatively (render loop) or by polling at a
 * low rate (readouts, charts).
 */
export const rt = new SimulationRuntime();
