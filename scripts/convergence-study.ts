/**
 * Generates the validation figures and tables in docs/figures from the real
 * physics engine. Run with: npm run study
 * Nothing here is hand-drawn: if the engine were wrong, these plots would be.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  keplerConvergence, figureEightConvergence, energyDrift, divergence, figureEightBodies, FIGURE8_PERIOD,
  type ConvergenceResult,
} from '../src/lab/convergence';
import { plot } from './svgplot';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/figures');
mkdirSync(out, { recursive: true });
const VERLET = '#e8b45a', RK4 = '#7fb2e5', REF = '#5b6472';
const sci = (v: number) => v.toExponential(3);

// 1 ── Convergence order against the exact Kepler solution ────────────────
const kv = keplerConvergence('verlet', { levels: 7 });
const kr = keplerConvergence('rk4', { levels: 7 });
const fv = figureEightConvergence('verlet', 6);
const fr = figureEightConvergence('rk4', 6);

const refLine = (r: ConvergenceResult, order: number) => {
  const p = r.points[0], q = r.points[r.fitRange[1]];
  return { x: [p.dt, q.dt], y: [p.error * 2.2, p.error * 2.2 * (q.dt / p.dt) ** order] };
};
writeFileSync(`${out}/convergence.svg`, plot({
  title: 'Convergence order — eccentric Kepler orbit (e = 0.5)',
  subtitle: 'Global position error at t = 1.3 periods against the exact solution; Δt halved at each level',
  xLabel: 'timestep Δt', yLabel: 'position error', xLog: true, yLog: true,
  series: [
    { label: 'slope 2', color: REF, dash: '5 5', width: 1.5, ...refLine(kv, 2) },
    { label: 'slope 4', color: REF, dash: '2 4', width: 1.5, ...refLine(kr, 4) },
    { label: `Velocity Verlet (fit ${kv.fittedOrder.toFixed(2)})`, color: VERLET, points: true, x: kv.points.map((p) => p.dt), y: kv.points.map((p) => p.error) },
    { label: `RK4 (fit ${kr.fittedOrder.toFixed(2)})`, color: RK4, points: true, x: kr.points.map((p) => p.dt), y: kr.points.map((p) => p.error) },
  ],
}));

// 2 ── Work–precision: error against force evaluations ────────────────────
writeFileSync(`${out}/work-precision.svg`, plot({
  title: 'Work–precision — accuracy bought per force evaluation',
  subtitle: 'Same runs as above, plotted against total force evaluations (RK4 costs 4 per step, Verlet 1)',
  xLabel: 'force evaluations', yLabel: 'position error', xLog: true, yLog: true,
  series: [
    { label: 'Velocity Verlet', color: VERLET, points: true, x: kv.points.map((p) => p.forceEvals), y: kv.points.map((p) => p.error) },
    { label: 'RK4', color: RK4, points: true, x: kr.points.map((p) => p.forceEvals), y: kr.points.map((p) => p.error) },
  ],
}));

// 3 ── Long-term energy behaviour at equal work ────────────────────────────
const dv = energyDrift('verlet', { periods: 1000, evalsPerPeriod: 400, samples: 2000 });
const dr = energyDrift('rk4', { periods: 1000, evalsPerPeriod: 400, samples: 2000 });
const abs = (a: Float64Array) => Array.from(a, (v) => Math.abs(v) || NaN);
// envelope (running max over a window) makes the bounded oscillation readable on a log axis
const envelope = (a: number[], w = 20) => a.map((_, i) => Math.max(...a.slice(Math.max(0, i - w), i + 1).filter(Number.isFinite)));
writeFileSync(`${out}/energy-drift.svg`, plot({
  title: 'Energy error over 1000 orbits at equal work',
  subtitle: `400 force evaluations per orbit each: Verlet Δt = ${dv.dt.toFixed(4)}, RK4 Δt = ${dr.dt.toFixed(4)} (4× larger)`,
  xLabel: 'time (orbital periods)', yLabel: '|δE|  (envelope)', yLog: true,
  series: [
    { label: 'Velocity Verlet — bounded', color: VERLET, x: dv.t, y: envelope(abs(dv.dE)) },
    { label: 'RK4 — secular drift', color: RK4, x: dr.t, y: envelope(abs(dr.dE)) },
  ],
}));
writeFileSync(`${out}/angular-momentum.svg`, plot({
  title: 'Angular momentum error over 1000 orbits at equal work',
  subtitle: 'Verlet conserves L to round-off for central forces; RK4 does not',
  xLabel: 'time (orbital periods)', yLabel: '|δL|  (envelope)', yLog: true,
  series: [
    { label: 'Velocity Verlet', color: VERLET, x: dv.t, y: envelope(abs(dv.dL)) },
    { label: 'RK4', color: RK4, x: dr.t, y: envelope(abs(dr.dL)) },
  ],
}));

// 4 ── Stability vs chaos ──────────────────────────────────────────────────
const f8 = divergence(figureEightBodies(), 1e-6, FIGURE8_PERIOD / 2000, 2000 * 10, 500);
const py = divergence([
  { mass: 3, pos: [1, 3, 0], vel: [0, 0, 0] },
  { mass: 4, pos: [-2, -1, 0], vel: [0, 0, 0] },
  { mass: 5, pos: [1, -1, 0], vel: [0, 0, 0] },
], 1e-6, 1e-4, Math.round((FIGURE8_PERIOD * 10) / 1e-4), 500, { softening: 0.05 });
writeFileSync(`${out}/divergence.svg`, plot({
  title: 'Sensitivity to initial conditions',
  subtitle: 'Separation of two copies of each system started 10⁻⁶ apart',
  xLabel: 'time', yLabel: 'separation', yLog: true,
  series: [
    { label: 'Figure-eight (stable)', color: VERLET, x: f8.t, y: f8.sep },
    { label: 'Pythagorean, ε = 0.05 (chaotic)', color: '#ef8a6b', x: py.t, y: py.sep },
  ],
}));

// ── Tables ────────────────────────────────────────────────────────────────
const rows = [['problem', 'integrator', 'dt', 'steps', 'force_evals', 'position_error', 'max_rel_energy_error']];
for (const r of [kv, kr, fv, fr]) for (const p of r.points) {
  rows.push([r.problem, r.integrator, sci(p.dt), String(p.steps), String(p.forceEvals), sci(p.error), sci(p.maxEnergyError)]);
}
writeFileSync(`${out}/convergence.csv`, rows.map((r) => r.join(',')).join('\n') + '\n');

const peak = (a: Float64Array, lo: number, hi: number) => {
  let m = 0;
  for (let i = Math.floor(lo * a.length); i < Math.floor(hi * a.length); i++) m = Math.max(m, Math.abs(a[i]));
  return m;
};
const results = {
  generated: new Date().toISOString().slice(0, 10),
  order: {
    kepler: { verlet: kv.fittedOrder, rk4: kr.fittedOrder },
    figure8: { verlet: fv.fittedOrder, rk4: fr.fittedOrder },
  },
  drift1000orbits: {
    evalsPerOrbit: 400,
    verlet: { dt: dv.dt, first10pct: peak(dv.dE, 0, 0.1), last10pct: peak(dv.dE, 0.9, 1), maxAngMom: peak(dv.dL, 0, 1) },
    rk4: { dt: dr.dt, first10pct: peak(dr.dE, 0, 0.1), last10pct: peak(dr.dE, 0.9, 1), maxAngMom: peak(dr.dL, 0, 1) },
  },
  divergence: { figure8Final: f8.sep[f8.sep.length - 1], pythagoreanFinal: py.sep[py.sep.length - 1] },
};
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2) + '\n');

const tbl = (r: ConvergenceResult) => r.points.map((p, i) => {
  const ratio = i ? (r.points[i - 1].error / p.error).toFixed(2) : '—';
  return `  ${sci(p.dt)}  ${String(p.forceEvals).padStart(8)}  ${sci(p.error)}  ${ratio.padStart(6)}`;
}).join('\n');
console.log('Kepler e=0.5 — Velocity Verlet (fitted order %s)\n  dt          evals     error      ratio\n%s', kv.fittedOrder.toFixed(3), tbl(kv));
console.log('\nKepler e=0.5 — RK4 (fitted order %s, fit over levels %s)\n  dt          evals     error      ratio\n%s', kr.fittedOrder.toFixed(3), kr.fitRange.join('–'), tbl(kr));
console.log('\nFigure-eight self-convergence: Verlet %s, RK4 %s', fv.fittedOrder.toFixed(3), fr.fittedOrder.toFixed(3));
console.log('\n1000 orbits, 400 evals/orbit — peak |δE| first 10 % → last 10 %');
console.log('  Verlet  %s → %s   (max |δL| %s)', sci(results.drift1000orbits.verlet.first10pct), sci(results.drift1000orbits.verlet.last10pct), sci(results.drift1000orbits.verlet.maxAngMom));
console.log('  RK4     %s → %s   (max |δL| %s)', sci(results.drift1000orbits.rk4.first10pct), sci(results.drift1000orbits.rk4.last10pct), sci(results.drift1000orbits.rk4.maxAngMom));
console.log('\nSeparation after 10 figure-eight periods from 1e-6: figure-eight %s, Pythagorean %s', sci(results.divergence.figure8Final), sci(results.divergence.pythagoreanFinal));
console.log('\nFigures written to docs/figures/');
