import type { ExperimentDef, ScenarioBody } from '../types';
import { C } from './palette';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const accretion: ExperimentDef = {
  id: 'accretion',
  index: '08',
  title: 'Accretion Disc',
  tagline: 'Dozens of bodies, mutual gravity, inelastic mergers',
  description:
    'A ring of planetesimals orbits a star and stirs itself up through mutual gravity. When two overlap they merge, conserving mass and momentum. Each merger dissipates kinetic energy as a real physical loss: it is logged as an event and excluded from the energy-error curve, which keeps measuring only the integrator. Watch the body count fall as larger bodies sweep up their neighbours.',
  notes: [
    'Dimensionless units, G = 1, star mass 1; planetesimal masses ≈ 3×10⁻⁴ each.',
    'Collision radii are inflated by orders of magnitude so that mergers happen on a watchable timescale — a qualitative illustration of accretion, not a planet-formation model.',
    'Mergers are perfectly inelastic. Momentum error stays at round-off through every merger; check the Momentum chart.',
  ],
  params: [
    { key: 'n', label: 'Planetesimals', type: 'range', min: 10, max: 48, step: 1, default: 36, format: (v) => `${v}` },
    { key: 'seed', label: 'Random seed', type: 'range', min: 1, max: 20, step: 1, default: 3, format: (v) => `#${v}` },
  ],
  build: ({ n, seed }) => {
    const rand = mulberry32(seed * 7919);
    const palette = [C.blue, C.teal, C.violet, C.rose, C.green, C.grey, C.amber, C.coral];
    const bodies: ScenarioBody[] = [
      { name: 'Star', mass: 1, pos: [0, 0, 0], vel: [0, 0, 0], color: C.star, kind: 'star', radius: 0.13, physRadius: 0.04 },
    ];
    for (let i = 0; i < n; i++) {
      const r = 0.9 + 1.2 * rand();
      const th = 2 * Math.PI * rand();
      const mass = 3e-4 * (0.5 + rand());
      const v = Math.sqrt(1 / r) * (1 + 0.04 * (rand() - 0.5));
      const z = 0.05 * (rand() - 0.5);
      const vz = 0.03 * (rand() - 0.5);
      const phys = 0.025 * Math.cbrt(mass / 3e-4);
      bodies.push({
        name: `P${String(i + 1).padStart(2, '0')}`, mass,
        pos: [r * Math.cos(th), r * Math.sin(th), z],
        vel: [-v * Math.sin(th), v * Math.cos(th), vz],
        color: palette[i % palette.length], kind: 'body', radius: phys, physRadius: phys,
      });
    }
    return {
      bodies,
      G: 1, softening: 0, dt: 0.002, timeScale: 5, integrator: 'verlet', collisions: true,
      trail: { interval: 0.04, length: 120 },
      extent: 3.0,
      units: { length: '', time: '', mass: '' },
      probes: [{ label: 'Bodies remaining', structural: true, fn: (s) => s.n }],
      elevation: 50,
    };
  },
};
