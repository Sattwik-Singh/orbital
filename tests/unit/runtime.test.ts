import { describe, expect, it } from 'vitest';
import { SimulationRuntime } from '../../src/simulation/runtime';
import { EXPERIMENTS, defaultParams, getExperiment } from '../../src/simulation/presets';
import {
  createSystem, mergeBodies, findCollision, linearMomentum, totalMass, computeDiagnostics, norm3,
} from '../../src/physics';

const fresh = (id: string, opts = { frameBudgetMs: 0, maxStepsPerFrame: 1e9 }) => {
  const def = getExperiment(id);
  const rt = new SimulationRuntime(opts);
  rt.load(def.build(defaultParams(def)));
  return rt;
};
const same = (a: SimulationRuntime, b: SimulationRuntime) =>
  a.state.t === b.state.t &&
  a.state.pos.every((x, i) => Object.is(x, b.state.pos[i])) &&
  a.state.vel.every((x, i) => Object.is(x, b.state.vel[i]));

describe('T19 — determinism', () => {
  for (const id of ['figure-eight', 'solar-system', 'accretion']) {
    it(`${id}: two runs are bit-identical`, () => {
      const a = fresh(id), b = fresh(id);
      for (let k = 0; k < 3000; k++) { a.stepOnce(); b.stepOnce(); }
      expect(same(a, b)).toBe(true);
    });
  }
});

describe('T20 — physics is independent of how frames chunk time', () => {
  it('uneven frames give the bit-identical state as one big frame', () => {
    const a = fresh('figure-eight'), b = fresh('figure-eight'), c = fresh('figure-eight');
    const dt = a.dt;
    a.advanceSimTime(1 * dt); a.advanceSimTime(7 * dt); a.advanceSimTime(992 * dt);
    b.advanceSimTime(1000 * dt);
    // irregular "frame times" that are not multiples of dt
    let banked = 0;
    for (const f of [0.31, 2.77, 0.02, 13.4, 5.5]) { c.advanceSimTime(f * dt); banked += f; }
    c.advanceSimTime((1000 - banked) * dt);
    expect(a.steps).toBe(1000);
    expect(b.steps).toBe(1000);
    expect(c.steps).toBe(1000);
    expect(same(a, b)).toBe(true);
    expect(same(a, c)).toBe(true);
  });
  it('leftover time is banked, never dropped or double-spent', () => {
    const a = fresh('two-body');
    a.advanceSimTime(2.5 * a.dt);
    expect(a.steps).toBe(2);
    a.advanceSimTime(0.5 * a.dt);
    expect(a.steps).toBe(3);
  });
});

describe('T21 — the loop cannot spiral', () => {
  it('caps steps per frame, flags it, and discards the backlog', () => {
    const a = fresh('two-body', { frameBudgetMs: 0, maxStepsPerFrame: 50 });
    const n = a.advanceSimTime(10_000 * a.dt);
    expect(n).toBe(50);
    expect(a.fallingBehind).toBe(true);
    expect(a.accumulator).toBe(0);
    a.advanceSimTime(10 * a.dt);
    expect(a.fallingBehind).toBe(false);
  });
  it('does nothing while paused; clamps very long frames', () => {
    const a = fresh('two-body');
    expect(a.advance(1)).toBe(0);
    a.playing = true;
    a.advance(60); // a minute-long hitch counts as 0.1 s
    expect(a.state.t).toBeLessThanOrEqual(0.1 * a.timeScale + a.dt);
  });
});

describe('T22 — inelastic merge', () => {
  it('conserves mass and momentum exactly; places the body at the centre of mass', () => {
    const s = createSystem([
      { mass: 2, pos: [0, 0, 0], vel: [1, 0, 0] },
      { mass: 5, pos: [9, 9, 9], vel: [0, 0, 0] },
      { mass: 6, pos: [0.1, 0, 0], vel: [-1, 2, 0] },
    ]);
    expect(findCollision(s, [0.06, 0.06, 0.06])).toEqual([0, 2]);
    expect(findCollision(s, [0.04, 0.04, 0.04])).toBeNull();
    const p0 = linearMomentum(s), m0 = totalMass(s);
    const m = mergeBodies(s, 0, 2);
    expect(m.n).toBe(2);
    expect(totalMass(m)).toBe(m0);
    const p = linearMomentum(m);
    expect(Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2])).toBeLessThan(1e-14);
    expect(m.pos[0]).toBeCloseTo(0.075, 14);
    expect(Array.from(m.vel.subarray(0, 3))).toEqual([-0.5, 1.5, 0]);
    // kinetic energy is dissipated, never created
    expect(computeDiagnostics(m).kinetic).toBeLessThan(computeDiagnostics(s).kinetic);
  });

  it('runtime logs mergers and keeps the error curves about integration error only', () => {
    const rt = fresh('accretion');
    const p0 = norm3(computeDiagnostics(rt.state).momentum);
    const m0 = totalMass(rt.state), n0 = rt.state.n;
    rt.advanceSimTime(60);
    const merges = rt.events.filter((e) => e.kind === 'merge');
    expect(merges.length).toBeGreaterThan(0);
    expect(rt.state.n).toBe(n0 - merges.length);
    expect(rt.meta.length).toBe(rt.state.n);
    expect(rt.trails.n).toBe(rt.state.n);
    expect(Math.abs(totalMass(rt.state) - m0)).toBeLessThan(1e-14);
    expect(Math.abs(norm3(computeDiagnostics(rt.state).momentum) - p0)).toBeLessThan(1e-14);
    // each merger dissipates kinetic energy of relative motion
    expect(merges.every((e) => (e.kineticChange ?? 0) <= 0)).toBe(true);
    const r = rt.recorder;
    let worst = 0;
    for (let i = 0; i < r.length; i++) worst = Math.max(worst, Math.abs(r.dE[i]), r.dP[i]);
    expect(worst).toBeLessThan(1e-4);
  });
});

describe('editing and reset', () => {
  it('reset restores the exact initial state', () => {
    const rt = fresh('binary-star');
    const p0 = rt.state.pos.slice();
    rt.advanceSimTime(5);
    rt.reset();
    expect(rt.steps).toBe(0);
    expect(Array.from(rt.state.pos)).toEqual(Array.from(p0));
  });
  it('edits before the first step become the new initial conditions', () => {
    const rt = fresh('two-body');
    rt.editBody(1, { mass: 0.9 });
    rt.advanceSimTime(1);
    rt.reset();
    expect(rt.state.mass[1]).toBe(0.9);
  });
  it('add and remove keep state, metadata and trails in step', () => {
    const rt = fresh('two-body');
    rt.addBody({ mass: 0.01, pos: [3, 0, 0], vel: [0, 0.5, 0] }, { name: 'New', color: '#fff', kind: 'body', radius: 0.05, physRadius: 0 });
    expect([rt.state.n, rt.meta.length, rt.trails.n]).toEqual([3, 3, 3]);
    rt.advanceSimTime(0.5);
    rt.removeBody(0);
    expect([rt.state.n, rt.meta.length, rt.trails.n]).toEqual([2, 2, 2]);
    expect(rt.meta[1].name).toBe('New');
    rt.advanceSimTime(0.5);
    expect(Number.isFinite(rt.recorder.latest.energy)).toBe(true);
  });
  it('switching integrator mid-run stays consistent', () => {
    const rt = fresh('two-body');
    rt.advanceSimTime(1); rt.setIntegrator('rk4'); rt.advanceSimTime(1); rt.setIntegrator('verlet'); rt.advanceSimTime(1);
    expect(rt.recorder.maxAbsDE).toBeLessThan(1e-4);
  });
});

describe('every experiment loads and conserves what it should', () => {
  for (const def of EXPERIMENTS) {
    it(def.id, () => {
      const rt = new SimulationRuntime({ frameBudgetMs: 0, maxStepsPerFrame: 1e9 });
      const sc = def.build(defaultParams(def));
      rt.load(sc);
      rt.advanceSimTime(sc.timeScale * 5);
      const r = rt.recorder;
      expect(rt.steps).toBeGreaterThan(0);
      expect(Array.from(rt.state.pos).every(Number.isFinite)).toBe(true);
      expect(r.maxAbsDE).toBeLessThan(1e-3);
      for (let i = 0; i < r.length; i++) expect(r.dP[i]).toBeLessThan(1e-10);
    });
  }
});
