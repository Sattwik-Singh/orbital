import { describe, expect, it } from 'vitest';
import { SimulationRuntime } from '../../src/simulation/runtime';
import { getExperiment, defaultParams } from '../../src/simulation/presets';
import { planetStatesJ2000 } from '../../src/simulation/presets/solarSystem';
import { G_AU_DAY_MSUN, orbitalPeriod, stateToElements, DEG } from '../../src/physics';
import { PLANETS_J2000 } from '../../src/simulation/presets/data/planetsJ2000';

describe('Solar System from JPL elements at J2000', () => {
  it('state vectors reproduce the tabulated elements', () => {
    for (const { record, mass, r, v } of planetStatesJ2000()) {
      const el = stateToElements(r, v, G_AU_DAY_MSUN * (1 + mass));
      expect(el.a).toBeCloseTo(record.a, 10);
      expect(el.e).toBeCloseTo(record.e, 10);
      expect(Math.abs(el.i - Math.abs(record.I) * DEG)).toBeLessThan(1e-10);
    }
  });

  it('T25 — Earth is near perihelion at J2000 (1 Jan 2000): r ≈ 0.983 au', () => {
    const earth = planetStatesJ2000()[2];
    const r = Math.hypot(...earth.r);
    expect(r).toBeGreaterThan(0.981);
    expect(r).toBeLessThan(0.985);
    // speed near perihelion ≈ 30.3 km/s ≈ 0.0175 au/day
    expect(Math.hypot(...earth.v)).toBeCloseTo(0.0175, 3);
  });

  it('T26 — simulated sidereal periods match Kepler’s third law to < 0.5 %', () => {
    const def = getExperiment('solar-system');
    const rt = new SimulationRuntime({ frameBudgetMs: 0, maxStepsPerFrame: 1e9 });
    rt.load(def.build(defaultParams(def)));
    const idx = [1, 3, 5]; // Mercury, Earth, Jupiter (body 0 is the Sun)
    const angle0 = idx.map(() => 0), wound = idx.map(() => 0), period = idx.map(() => NaN);
    const ang = (i: number) => Math.atan2(rt.state.pos[3 * i + 1] - rt.state.pos[1], rt.state.pos[3 * i] - rt.state.pos[0]);
    let prev = idx.map(ang);
    idx.forEach((_, k) => (angle0[k] = prev[k]));
    const total = Math.round(4500 / rt.dt);
    for (let s = 0; s < total; s++) {
      rt.stepOnce();
      idx.forEach((i, k) => {
        if (!Number.isNaN(period[k])) return;
        const a = ang(i);
        let d = a - prev[k];
        if (d < -Math.PI) d += 2 * Math.PI;
        if (d > Math.PI) d -= 2 * Math.PI;
        const before = wound[k];
        wound[k] += d;
        prev[k] = a;
        if (wound[k] >= 2 * Math.PI) {
          // linear interpolation inside the step
          period[k] = rt.state.t - rt.dt * ((wound[k] - 2 * Math.PI) / (wound[k] - before));
        }
      });
    }
    idx.forEach((i, k) => {
      const p = PLANETS_J2000[i - 1];
      const kepler = orbitalPeriod(p.a, G_AU_DAY_MSUN * (1 + 1 / p.sunMassRatio));
      expect(Math.abs(period[k] / kepler - 1)).toBeLessThan(5e-3);
    });
    // textbook values in days
    expect(period[0]).toBeGreaterThan(87.5); expect(period[0]).toBeLessThan(88.5);
    expect(period[1]).toBeGreaterThan(364.5); expect(period[1]).toBeLessThan(366);
    expect(period[2]).toBeGreaterThan(4300); expect(period[2]).toBeLessThan(4370);
    console.log('simulated sidereal periods [d]: Mercury %s, Earth %s, Jupiter %s',
      period[0].toFixed(3), period[1].toFixed(3), period[2].toFixed(1));
    expect(rt.recorder.maxAbsDE).toBeLessThan(1e-6);
  });
});
