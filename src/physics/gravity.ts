import type { SystemState } from './types';

/**
 * Pairwise Newtonian accelerations at arbitrary positions.
 *
 *   a_i = G Σ_{j≠i} m_j (r_j - r_i) / (|r_j - r_i|² + ε²)^{3/2}
 *
 * Each pair (i<j) is visited once and applied with opposite signs, so
 * Σ m_i a_i = 0 holds to round-off by construction (Newton's third law).
 * Cost: n(n-1)/2 pair evaluations.
 *
 * With ε = 0 and coincident bodies the pair is skipped (the force direction
 * is undefined); with ε > 0 the softened force is exactly zero there.
 */
export function accelerationsAt(
  mass: Float64Array,
  pos: Float64Array,
  n: number,
  G: number,
  softening: number,
  out: Float64Array,
): void {
  const eps2 = softening * softening;
  out.fill(0, 0, 3 * n);
  for (let i = 0; i < n; i++) {
    const ix = 3 * i;
    const xi = pos[ix], yi = pos[ix + 1], zi = pos[ix + 2];
    const mi = mass[i];
    let ax = 0, ay = 0, az = 0;
    for (let j = i + 1; j < n; j++) {
      const jx = 3 * j;
      const dx = pos[jx] - xi;
      const dy = pos[jx + 1] - yi;
      const dz = pos[jx + 2] - zi;
      const d2 = dx * dx + dy * dy + dz * dz + eps2;
      if (d2 === 0) continue;
      const inv = 1 / (d2 * Math.sqrt(d2));
      const sj = G * mass[j] * inv;
      const si = G * mi * inv;
      ax += sj * dx; ay += sj * dy; az += sj * dz;
      out[jx] -= si * dx; out[jx + 1] -= si * dy; out[jx + 2] -= si * dz;
    }
    out[ix] += ax; out[ix + 1] += ay; out[ix + 2] += az;
  }
}

/** Recompute `s.acc` from the current positions. */
export function computeAccelerations(s: SystemState): void {
  accelerationsAt(s.mass, s.pos, s.n, s.G, s.softening, s.acc);
}

/**
 * Softened gravitational potential energy,
 *   U = -G Σ_{i<j} m_i m_j / sqrt(|r_i - r_j|² + ε²),
 * the potential whose negative gradient is exactly the force above.
 */
export function potentialEnergy(s: SystemState): number {
  const { n, mass, pos, G } = s;
  const eps2 = s.softening * s.softening;
  let u = 0;
  for (let i = 0; i < n; i++) {
    const ix = 3 * i;
    for (let j = i + 1; j < n; j++) {
      const jx = 3 * j;
      const dx = pos[jx] - pos[ix];
      const dy = pos[jx + 1] - pos[ix + 1];
      const dz = pos[jx + 2] - pos[ix + 2];
      const d2 = dx * dx + dy * dy + dz * dz + eps2;
      if (d2 === 0) continue;
      u -= (G * mass[i] * mass[j]) / Math.sqrt(d2);
    }
  }
  return u;
}
