import { createIntegrator, createSystem, toCenterOfMassFrame, computeAccelerations } from '../../physics';
import type { ExperimentDef } from '../types';
import { C } from './palette';

const M_SUN = 1, M_PLANET = 1e-3, M_CRAFT = 1e-12;
const V_INF = 0.4;
const T_ENCOUNTER = 4.2;
const DT = 1e-4;

/**
 * Build the flyby backwards. At the encounter time the spacecraft is placed at
 * periapsis of its hyperbola about the planet, with exactly the speed that
 * corresponds to a hyperbolic excess V_INF. The whole three-body system is
 * then integrated backwards with velocity Verlet (which is time-reversible)
 * to obtain initial conditions that lead to that encounter.
 */
export function slingshotInitialState(rp: number, side: number) {
  const omega = Math.sqrt(M_SUN + M_PLANET);
  const th = omega * T_ENCOUNTER;
  const rHat = [Math.cos(th), Math.sin(th)];
  const vHat = [-Math.sin(th), Math.cos(th)];
  const planetPos = [rHat[0], rHat[1]];
  const planetVel = [omega * vHat[0], omega * vHat[1]];
  // side = +1: periapsis behind the planet (trailing side) → energy gain.
  // side = -1: periapsis ahead of the planet (leading side) → energy loss.
  const n = [-side * vHat[0], -side * vHat[1]];
  const vp = Math.sqrt(V_INF * V_INF + (2 * M_PLANET) / rp);
  const s = createSystem([
    { mass: M_SUN, pos: [0, 0, 0], vel: [0, 0, 0] },
    { mass: M_PLANET, pos: [planetPos[0], planetPos[1], 0], vel: [planetVel[0], planetVel[1], 0] },
    {
      mass: M_CRAFT,
      pos: [planetPos[0] + rp * n[0], planetPos[1] + rp * n[1], 0],
      vel: [planetVel[0] + vp * rHat[0], planetVel[1] + vp * rHat[1], 0],
    },
  ]);
  toCenterOfMassFrame(s);
  computeAccelerations(s);
  const integ = createIntegrator('verlet');
  const steps = Math.round(T_ENCOUNTER / DT);
  for (let k = 0; k < steps; k++) integ.step(s, -DT);
  return s;
}

export const slingshot: ExperimentDef = {
  id: 'slingshot',
  index: '07',
  title: 'Gravitational Slingshot',
  tagline: 'Stealing orbital energy from a moving planet',
  description:
    'A spacecraft swings past a planet. In the planet’s frame nothing is gained: it arrives and leaves at the same speed, merely turned. Set the reference frame to Planet to see the symmetric hyperbola. But the planet is moving, so in the Sun’s frame that turn changes the spacecraft’s speed. The Probe chart shows the craft’s orbital energy about the Sun: constant before, constant after, with a step at the encounter. Pass ahead of the planet instead and the step goes down.',
  notes: [
    'Dimensionless units: G = 1, Sun mass 1, planet mass 10⁻³ on a circular orbit of radius 1, spacecraft mass 10⁻¹².',
    'Initial conditions are produced by integrating backwards from periapsis of a hyperbola with excess speed v∞ = 0.4 — using the same engine, relying on Verlet’s time-reversibility.',
    'Energy is exchanged, not created: the planet slows by an immeasurably small amount. Total energy and momentum remain conserved, as the diagnostics show.',
  ],
  params: [
    {
      key: 'side', label: 'Pass', type: 'choice', default: 1,
      options: [{ value: 1, label: 'Behind planet (gain)' }, { value: -1, label: 'Ahead of planet (lose)' }],
    },
    {
      key: 'rp', label: 'Closest approach', type: 'range', min: 0.002, max: 0.03, step: 0.001, default: 0.004,
      hint: 'A closer pass bends the path more',
    },
  ],
  build: ({ rp, side }) => {
    const s = slingshotInitialState(rp, side);
    const b = (i: number) => ({
      mass: s.mass[i],
      pos: [s.pos[3 * i], s.pos[3 * i + 1], s.pos[3 * i + 2]] as [number, number, number],
      vel: [s.vel[3 * i], s.vel[3 * i + 1], s.vel[3 * i + 2]] as [number, number, number],
    });
    // Specific orbital energy of the spacecraft about the Sun: ε = v²/2 − GM/r.
    const helioEnergy = (st: typeof s) => {
      const v = Math.hypot(st.vel[6] - st.vel[0], st.vel[7] - st.vel[1], st.vel[8] - st.vel[2]);
      const r = Math.hypot(st.pos[6] - st.pos[0], st.pos[7] - st.pos[1], st.pos[8] - st.pos[2]);
      return 0.5 * v * v - st.mass[0] / r;
    };
    return {
      bodies: [
        { ...b(0), name: 'Sun', color: C.star, kind: 'star', radius: 0.11, physRadius: 0.005 },
        { ...b(1), name: 'Planet', color: C.amber, kind: 'planet', radius: 0.05, physRadius: 0.0005 },
        { ...b(2), name: 'Spacecraft', color: C.white, kind: 'probe', radius: 0.028, physRadius: 0 },
      ],
      G: 1, softening: 0, dt: DT, timeScale: 0.9, integrator: 'verlet', collisions: false,
      trail: { interval: 0.01, length: 1600 },
      extent: side > 0 ? 3.2 : 3.6,
      units: { length: '', time: '', mass: '' },
      probes: [{ label: 'Spacecraft orbital energy about the Sun', fn: helioEnergy }],
      elevation: 72,
    };
  },
};
