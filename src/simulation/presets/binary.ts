import { twoBodyInitialConditions } from '../../physics';
import type { ExperimentDef } from '../types';
import { C } from './palette';

export const binary: ExperimentDef = {
  id: 'binary-star',
  index: '04',
  title: 'Binary Star',
  tagline: 'Two suns, one barycentre, one circumbinary planet',
  description:
    'Two stars orbit their common centre of mass — the barycentre, marked at the origin — on similar ellipses scaled by the inverse of their masses. A light planet circles both on an inclined orbit; its path is not a closed ellipse because the pair’s gravity is not that of a single point mass.',
  notes: [
    'Dimensionless units, G = 1. Star masses 1.0 and m₂; binary semi-major axis 1.',
    'The planet (mass 10⁻³) starts on the circular orbit it would have around a single body of the total mass, inclined 12°.',
  ],
  params: [
    { key: 'm2', label: 'Secondary mass', type: 'range', min: 0.2, max: 1, step: 0.01, default: 0.6 },
    { key: 'e', label: 'Binary eccentricity', type: 'range', min: 0, max: 0.6, step: 0.01, default: 0.3 },
  ],
  build: ({ m2, e }) => {
    const m1 = 1;
    const [a, b] = twoBodyInitialConditions(m1, m2, 1, e);
    const R = 4.2, inc = (12 * Math.PI) / 180;
    const v = Math.sqrt((m1 + m2) / R);
    const T = 2 * Math.PI / Math.sqrt(m1 + m2);
    return {
      bodies: [
        { ...a, name: 'Star A', color: C.star, kind: 'star', radius: 0.2, physRadius: 0.02 },
        { ...b, name: 'Star B', color: C.starCool, kind: 'star', radius: 0.12 + 0.07 * m2, physRadius: 0.015 },
        {
          name: 'Planet', mass: 1e-3, pos: [R, 0, 0], vel: [0, v * Math.cos(inc), v * Math.sin(inc)],
          color: C.blue, kind: 'planet', radius: 0.09, physRadius: 0.004,
        },
      ],
      G: 1, softening: 0, dt: T / 2500, timeScale: T / 4, integrator: 'verlet', collisions: false,
      trail: { interval: T / 150, length: 1400 },
      extent: 5.2,
      units: { length: '', time: '', mass: '' },
      probes: [{
        label: 'Stellar separation',
        fn: (s) => Math.hypot(s.pos[3] - s.pos[0], s.pos[4] - s.pos[1], s.pos[5] - s.pos[2]),
      }],
      elevation: 38,
    };
  },
};
