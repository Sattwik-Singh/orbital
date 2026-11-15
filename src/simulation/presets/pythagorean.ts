import type { ExperimentDef } from '../types';
import { C } from './palette';

export const pythagorean: ExperimentDef = {
  id: 'three-body-chaos',
  index: '03',
  title: 'Three-Body Chaos',
  tagline: 'Burrau’s Pythagorean problem',
  description:
    'Masses 3, 4 and 5 start at rest on the corners of a 3-4-5 triangle. They fall into a series of violent close encounters with no repeating pattern. The Divergence chart shows a twin system displaced by 10⁻⁶ separating exponentially: the hallmark of chaos. This experiment is also deliberately hard on the integrator — set softening to zero and watch the energy error jump at each close pass. The system eventually flings its members apart; press R to replay.',
  notes: [
    'Configuration: Burrau (1913); studied numerically by Szebehely & Peters (1967).',
    'A fixed timestep cannot resolve arbitrarily close encounters. By default the force is Plummer-softened (ε = 0.05), which changes the physics at short range — this is a softened system, not the exact Pythagorean problem, and it will not reproduce the published final escape.',
    'With ε = 0 the energy error becomes large: an honest demonstration of the method’s limits, not a bug.',
  ],
  params: [
    { key: 'eps', label: 'Softening ε', type: 'range', min: 0, max: 0.1, step: 0.005, default: 0.05, hint: '0 = exact Newtonian force' },
  ],
  build: ({ eps }) => ({
    bodies: [
      { name: 'Mass 3', mass: 3, pos: [1, 3, 0], vel: [0, 0, 0], color: C.teal, kind: 'star', radius: 0.16, physRadius: 0 },
      { name: 'Mass 4', mass: 4, pos: [-2, -1, 0], vel: [0, 0, 0], color: C.amber, kind: 'star', radius: 0.18, physRadius: 0 },
      { name: 'Mass 5', mass: 5, pos: [1, -1, 0], vel: [0, 0, 0], color: C.coral, kind: 'star', radius: 0.2, physRadius: 0 },
    ],
    G: 1, softening: eps, dt: 1e-4, timeScale: 2.5, integrator: 'verlet', collisions: false,
    trail: { interval: 0.01, length: 900 },
    extent: 4.6,
    units: { length: '', time: '', mass: '' },
    shadowDelta: 1e-6,
    elevation: 70,
  }),
};
