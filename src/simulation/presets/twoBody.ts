import { orbitalPeriod, twoBodyAnalyticRelative, twoBodyInitialConditions } from '../../physics';
import type { ExperimentDef } from '../types';
import { C } from './palette';

export const twoBody: ExperimentDef = {
  id: 'two-body',
  index: '01',
  title: 'Two-Body Orbit',
  tagline: 'The one problem with an exact answer',
  description:
    'Two bodies orbit their common centre of mass on Kepler ellipses. Because this problem has a closed-form solution, the Probe chart shows the live distance between the simulated orbit and the exact one — the integrator’s true error, not a proxy. Switch between Verlet and RK4 and change Δt to see it respond.',
  notes: [
    'Dimensionless units, G = 1, relative semi-major axis a = 1.',
    'Bodies start at periapsis in the centre-of-mass frame.',
    'The exact reference solves Kepler’s equation M = E − e sin E by Newton iteration.',
  ],
  params: [
    { key: 'q', label: 'Mass ratio m₂/m₁', type: 'range', min: 0.01, max: 1, step: 0.01, default: 0.35 },
    { key: 'e', label: 'Eccentricity', type: 'range', min: 0, max: 0.9, step: 0.01, default: 0.5 },
  ],
  build: ({ q, e }) => {
    const m1 = 1, m2 = q, a = 1, mu = m1 + m2;
    const [b1, b2] = twoBodyInitialConditions(m1, m2, a, e);
    const T = orbitalPeriod(a, mu);
    return {
      bodies: [
        { ...b1, name: 'Primary', color: C.star, kind: 'star', radius: 0.085, physRadius: 0.02 },
        { ...b2, name: 'Companion', color: C.blue, kind: 'planet', radius: 0.04 + 0.035 * Math.cbrt(q), physRadius: 0.01 },
      ],
      G: 1, softening: 0, dt: T / 2000, timeScale: T / 6, integrator: 'verlet', collisions: false,
      trail: { interval: T / 400, length: 480 },
      extent: 1.7 * (1 + e) * 0.75 + 0.4,
      units: { length: '', time: '', mass: '' },
      probes: [{
        label: 'Error vs exact Kepler orbit', log: true,
        fn: (s) => {
          const ex = twoBodyAnalyticRelative(a, e, mu, s.t);
          return Math.hypot(s.pos[3] - s.pos[0] - ex[0], s.pos[4] - s.pos[1] - ex[1], s.pos[5] - s.pos[2] - ex[2]);
        },
      }],
      elevation: 55,
    };
  },
};
