import type { ExperimentDef, ScenarioBody } from '../types';
import { C } from './palette';

export const escapeVelocity: ExperimentDef = {
  id: 'escape',
  index: '06',
  title: 'Escape Velocity',
  tagline: 'Bound or free is decided by the sign of the energy',
  description:
    'Four test bodies leave the same point with different speeds, in units of the local escape speed v_esc = √(2GM/r). Below 1 the specific orbital energy ε = v²/2 − GM/r is negative and the path is a closed ellipse; at exactly 1 it is a parabola; above 1 a hyperbola that never returns. Move the slider to place your own launch between them.',
  notes: [
    'Dimensionless units, G = M = 1, launch radius r = 1, so v_esc = √2.',
    'Test bodies have mass 10⁻⁹: they feel the primary but barely each other.',
    'Total energy is ≈ 0 for this system, so the energy error is normalised by T₀ + |U₀| rather than |E₀|.',
  ],
  params: [
    {
      key: 'k', label: 'Launch speed / v_esc', type: 'range', min: 0.5, max: 1.4, step: 0.005, default: 0.92,
      format: (v) => `${v.toFixed(3)} × v_esc`,
    },
  ],
  build: ({ k }) => {
    const vesc = Math.SQRT2;
    const mk = (name: string, f: number, color: string, radius: number): ScenarioBody => ({
      name, mass: 1e-9, pos: [1, 0, 0], vel: [0, f * vesc, 0], color, kind: 'probe', radius, physRadius: 0,
    });
    return {
      bodies: [
        { name: 'Primary', mass: 1, pos: [0, 0, 0], vel: [0, 0, 0], color: C.star, kind: 'star', radius: 0.22, physRadius: 0.05 },
        mk(`Yours · ${k.toFixed(3)}`, k, C.white, 0.085),
        mk('0.80 · ellipse', 0.8, C.teal, 0.055),
        mk('1.00 · parabola', 1.0, C.amber, 0.055),
        mk('1.20 · hyperbola', 1.2, C.coral, 0.055),
      ],
      G: 1, softening: 0, dt: 0.002, timeScale: 3.5, integrator: 'verlet', collisions: false,
      trail: { interval: 0.04, length: 1500 },
      extent: 7.5,
      units: { length: '', time: '', mass: '' },
      probes: [1, 2, 3, 4].map((i) => ({
        label: ['Yours', '0.80', '1.00', '1.20'][i - 1],
        fn: (s) => Math.hypot(s.pos[3 * i] - s.pos[0], s.pos[3 * i + 1] - s.pos[1], s.pos[3 * i + 2] - s.pos[2]),
      })),
      elevation: 68,
    };
  },
};
