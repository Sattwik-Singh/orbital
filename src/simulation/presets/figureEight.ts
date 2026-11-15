import { FIGURE8_PERIOD, figureEightBodies } from '../../lab/convergence';
import type { ExperimentDef } from '../types';
import { C } from './palette';

export const figureEight: ExperimentDef = {
  id: 'figure-eight',
  index: '02',
  title: 'Figure-Eight Choreography',
  tagline: 'Three equal masses chasing each other on one curve',
  description:
    'A remarkable periodic solution of the three-body problem: three equal masses follow the same figure-eight path, one third of a period apart. The Divergence chart tracks a twin system displaced by 10⁻⁶ — on this stable orbit the twins stay together. Raise the perturbation to push the system off the choreography and watch how far it can be bent before it breaks.',
  notes: [
    'Initial conditions: Chenciner & Montgomery, Annals of Mathematics 152 (2000); numerical values after C. Simó. Orbit first found numerically by C. Moore (1993).',
    'G = 1, m = 1, period T ≈ 6.32591398. Total linear and angular momentum are exactly zero.',
    'The published values have 8 significant digits, so the orbit closes to ≈ 3×10⁻⁸, not to round-off.',
  ],
  params: [
    {
      key: 'kick', label: 'Velocity perturbation', type: 'range', min: 0, max: 0.2, step: 0.002, default: 0,
      hint: 'Added to the x-velocity of one body',
    },
  ],
  build: ({ kick }) => {
    const b = figureEightBodies();
    b[2].vel[0] += kick;
    const T = FIGURE8_PERIOD;
    const colors = [C.amber, C.teal, C.coral];
    return {
      bodies: b.map((body, i) => ({
        ...body, name: ['Alpha', 'Beta', 'Gamma'][i], color: colors[i], kind: 'star' as const, radius: 0.06, physRadius: 0.01,
      })),
      G: 1, softening: 0, dt: T / 2000, timeScale: T / 8, integrator: 'verlet', collisions: false,
      trail: { interval: T / 600, length: 600 },
      extent: 1.55,
      units: { length: '', time: '', mass: '' },
      shadowDelta: 1e-6,
      elevation: 62,
    };
  },
};
