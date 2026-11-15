import { AU_KM, DEG, G_AU_DAY_MSUN, elementsToState } from '../../physics';
import type { ExperimentDef, ScenarioBody } from '../types';
import { PLANETS_J2000, SUN_RADIUS_KM } from './data/planetsJ2000';
import { C } from './palette';

const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

/** Heliocentric state vectors (au, au/day) of the planets at J2000 from the JPL elements. */
export function planetStatesJ2000() {
  return PLANETS_J2000.map((p) => {
    const mass = 1 / p.sunMassRatio;
    const mu = G_AU_DAY_MSUN * (1 + mass);
    const { r, v } = elementsToState({
      a: p.a, e: p.e, i: p.I * DEG,
      Omega: p.longNode * DEG,
      omega: (p.longPeri - p.longNode) * DEG, // ω = ϖ − Ω
      M: (p.L - p.longPeri) * DEG, // M = L − ϖ
    }, mu);
    return { record: p, mass, r, v };
  });
}

export const solarSystem: ExperimentDef = {
  id: 'solar-system',
  index: '05',
  title: 'Solar System',
  tagline: 'Sun and eight planets from JPL elements at J2000',
  description:
    'The Sun and eight planets, started from published orbital elements and then integrated as a full mutually-interacting N-body system. The Probe chart shows the Earth–Sun distance swinging between perihelion (≈ 0.983 au, early January) and aphelion (≈ 1.017 au, early July).',
  notes: [
    'Initial conditions: JPL “Approximate Positions of the Planets”, Table 1 (Standish & Williams), epoch J2000.0, mean ecliptic and equinox of J2000.',
    'Masses: IAU 1976 / DE405 Sun-to-planet ratios (planetary systems including moons). “Earth” is the Earth–Moon barycentre.',
    'Units: au, days, solar masses; G = k² with the Gaussian constant k = 0.01720209895.',
    'Simplified: Newtonian point masses only — no general relativity (so no 43″/century of Mercury’s perihelion advance), no moons, asteroids or Pluto. Elements are converted as two-body orbits about the Sun, then shifted to the barycentre. This is an educational approximation, not an ephemeris.',
    'Displayed sizes are exaggerated; switch to true scale to see why.',
  ],
  params: [
    {
      key: 'view', label: 'Framing', type: 'choice', default: 0,
      options: [{ value: 0, label: 'Inner planets' }, { value: 1, label: 'Whole system' }],
    },
  ],
  build: ({ view }) => {
    const outer = view === 1;
    const k = outer ? 1 : 0.16;
    const bodies: ScenarioBody[] = [
      {
        name: 'Sun', mass: 1, pos: [0, 0, 0], vel: [0, 0, 0], color: C.star, kind: 'star',
        radius: 0.5 * k, physRadius: SUN_RADIUS_KM / AU_KM,
      },
      ...planetStatesJ2000().map(({ record, mass, r, v }) => ({
        name: record.name, mass, pos: r, vel: v, color: record.color, kind: 'planet' as const,
        radius: (record.radiusKm > 20000 ? 0.34 + record.radiusKm / 200000 : 0.14 + record.radiusKm / 60000) * k * (outer ? 1.6 : 1),
        physRadius: record.radiusKm / AU_KM,
      })),
    ];
    return {
      bodies,
      G: G_AU_DAY_MSUN, softening: 0, dt: 0.25, timeScale: outer ? 600 : 50, integrator: 'verlet', collisions: false,
      trail: outer ? { interval: 40, length: 1600 } : { interval: 2, length: 360 },
      extent: outer ? 34 : 1.9,
      units: { length: 'au', time: 'd', mass: 'M☉' },
      probes: [{
        label: 'Earth–Sun distance', unit: 'au',
        fn: (s) => Math.hypot(s.pos[9] - s.pos[0], s.pos[10] - s.pos[1], s.pos[11] - s.pos[2]),
      }],
      formatTime: (t) => new Date(J2000_MS + t * 86_400_000).toISOString().slice(0, 10),
      elevation: 48,
    };
  },
};
