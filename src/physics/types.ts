/**
 * Core state of an N-body gravitational system.
 *
 * Structure-of-arrays in Float64Array: contiguous, allocation-free in the hot
 * loop, and full IEEE-754 double precision. Nothing in this folder may import
 * from the DOM, React or Three.js — the physics core is pure and runs
 * unchanged in tests, Node scripts, the browser and Web Workers.
 */
export interface SystemState {
  /** Number of bodies. */
  n: number;
  /** Masses, length n. */
  mass: Float64Array;
  /** Positions, length 3n: [x0, y0, z0, x1, y1, z1, ...]. */
  pos: Float64Array;
  /** Velocities, length 3n. */
  vel: Float64Array;
  /**
   * Accelerations at `pos`, length 3n. Kept current by velocity Verlet (which
   * reuses it between steps); RK4 leaves it stale — see Integrator.leavesAccCurrent.
   */
  acc: Float64Array;
  /** Simulation time. */
  t: number;
  /** Gravitational constant in the system's units. */
  G: number;
  /**
   * Plummer softening length ε. The SAME ε enters the force and the potential
   * energy, so that F = -∇U holds exactly for the softened system.
   */
  softening: number;
}

export type Vec3 = [number, number, number];

export interface BodyInit {
  mass: number;
  pos: Vec3;
  vel: Vec3;
}

export interface SystemOptions {
  G?: number;
  softening?: number;
  t?: number;
}
