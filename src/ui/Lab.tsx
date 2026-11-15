import { useEffect, useMemo, useRef, useState } from 'react';
import type uPlot from 'uplot';
import type { LabRequest, LabResponse } from '../lab/lab.worker';
import type { ConvergenceResult, LabProblem } from '../lab/convergence';
import { useStore } from '../state/store';
import { Chart } from './Chart';
import { Segmented, Slider } from './controls';
import { CloseIcon } from './icons';
import { sci } from './format';

const VERLET = '#e8b45a', RK4 = '#7fb2e5', REF = '#626b7b';

/** Merge several (x, y) series onto one sorted x axis, as uPlot wants. */
function align(series: { x: number[]; y: number[] }[]): uPlot.AlignedData {
  const xs = Array.from(new Set(series.flatMap((s) => s.x))).sort((a, b) => a - b);
  const idx = new Map(xs.map((x, i) => [x, i]));
  const cols = series.map((s) => {
    const col: (number | null)[] = new Array(xs.length).fill(null);
    s.x.forEach((x, i) => { col[idx.get(x)!] = s.y[i]; });
    return col;
  });
  return [xs, ...cols];
}

const envelope = (a: Float64Array, w = 12) => Array.from(a, (_, i) => {
  let m = 0;
  for (let k = Math.max(0, i - w); k <= i; k++) m = Math.max(m, Math.abs(a[k]));
  return Math.max(m, 1e-17);
});
const peak = (a: Float64Array, lo: number, hi: number) => {
  let m = 0;
  for (let i = Math.floor(lo * a.length); i < Math.floor(hi * a.length); i++) m = Math.max(m, Math.abs(a[i]));
  return m;
};

function Figure({ title, legend, caption, children }: { title: string; legend: { label: string; color: string; dash?: boolean }[]; caption: React.ReactNode; children: React.ReactNode }) {
  return (
    <figure className="flex min-w-0 flex-col rounded-lg border border-line bg-void">
      <figcaption className="px-4 pt-3.5">
        <h3 className="wide text-[13px] font-semibold text-bone">{title}</h3>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
          {legend.map((l) => (
            <span key={l.label} className="flex items-center gap-1.5 text-[11.5px] text-slate">
              <i className="inline-block h-0 w-4 border-t-2" style={{ borderColor: l.color, borderStyle: l.dash ? 'dashed' : 'solid' }} />{l.label}
            </span>
          ))}
        </div>
      </figcaption>
      <div className="h-[250px] px-1 pt-1">{children}</div>
      <p className="border-t border-line px-4 py-3 text-[12px] leading-relaxed text-slate">{caption}</p>
    </figure>
  );
}

function OrderTable({ r }: { r: ConvergenceResult }) {
  return (
    <table className="num narrow w-full text-right text-[12px]">
      <thead>
        <tr className="text-dim">
          <th className="py-1 pr-3 text-left font-normal">Δt</th><th className="py-1 pr-3 font-normal">Force evals</th>
          <th className="py-1 pr-3 font-normal">Position error</th><th className="py-1 font-normal">Error ratio</th>
        </tr>
      </thead>
      <tbody>
        {r.points.map((p, i) => (
          <tr key={p.dt} className="border-t border-line text-slate">
            <td className="py-1 pr-3 text-left">{sci(p.dt, 2)}</td><td className="py-1 pr-3">{p.forceEvals.toLocaleString('en-US')}</td>
            <td className="py-1 pr-3 text-bone">{sci(p.error, 2)}</td>
            <td className="py-1">{i ? (r.points[i - 1].error / p.error).toFixed(2) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Integrator Lab: runs the numerical-methods experiments live, in a Web
 * Worker, with the same code the automated tests use. Nothing here is a
 * stored picture — every point is computed when the panel opens.
 */
export function Lab() {
  const setLabOpen = useStore((s) => s.setLabOpen);
  const [problem, setProblem] = useState<LabProblem>('kepler');
  const [e, setE] = useState(0.5);
  const [periods, setPeriods] = useState(1000);
  const [res, setRes] = useState<LabResponse | null>(null);
  const [busy, setBusy] = useState(true);
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL('../lab/lab.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (ev: MessageEvent<LabResponse>) => {
      if (ev.data.id !== reqId.current) return;
      setRes(ev.data);
      setBusy(false);
    };
    return () => w.terminate();
  }, []);

  useEffect(() => {
    const id = ++reqId.current;
    setBusy(true);
    const t = setTimeout(() => {
      const req: LabRequest = { id, problem, e, periods, evalsPerPeriod: 400 };
      worker.current?.postMessage(req);
    }, 120);
    return () => clearTimeout(t);
  }, [problem, e, periods]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setLabOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setLabOpen]);

  const view = useMemo(() => {
    if (!res) return null;
    const { verlet: cv, rk4: cr } = res.convergence;
    const { verlet: dv, rk4: dr } = res.drift;
    const guide = (r: ConvergenceResult, order: number) => {
      const a = r.points[0], b = r.points[r.fitRange[1]];
      return { x: [a.dt, b.dt], y: [a.error * 2.5, a.error * 2.5 * (b.dt / a.dt) ** order] };
    };
    return {
      cv, cr, dv, dr,
      conv: align([
        guide(cv, 2), guide(cr, 4),
        { x: cv.points.map((p) => p.dt), y: cv.points.map((p) => p.error) },
        { x: cr.points.map((p) => p.dt), y: cr.points.map((p) => p.error) },
      ]),
      work: align([
        { x: cv.points.map((p) => p.forceEvals), y: cv.points.map((p) => p.error) },
        { x: cr.points.map((p) => p.forceEvals), y: cr.points.map((p) => p.error) },
      ]),
      drift: [Array.from(dv.t), envelope(dv.dE), envelope(dr.dE)] as uPlot.AlignedData,
      angmom: [Array.from(dv.t), envelope(dv.dL), envelope(dr.dL)] as uPlot.AlignedData,
      vE: [peak(dv.dE, 0, 0.1), peak(dv.dE, 0.9, 1)], rE: [peak(dr.dE, 0, 0.1), peak(dr.dE, 0.9, 1)],
      vL: peak(dv.dL, 0, 1), rL: peak(dr.dL, 0, 1),
    };
  }, [res]);

  return (
    <div className="absolute inset-0 z-30 flex justify-center bg-void/80 backdrop-blur-sm" onClick={() => setLabOpen(false)}>
      <div
        role="dialog" aria-modal="true" aria-label="Integrator lab"
        className="sheet-in scroll m-3 h-fit max-h-[calc(100%-24px)] w-full max-w-[1180px] rounded-xl border border-line bg-ink shadow-[0_20px_80px_rgba(0,0,0,0.7)] md:m-6 md:max-h-[calc(100%-48px)]"
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-start gap-6 border-b border-line bg-ink/95 px-6 py-4 backdrop-blur">
          <div className="min-w-0 flex-1">
            <h2 className="wide text-[19px] font-semibold text-bone">Integrator lab</h2>
            <p className="mt-1 max-w-[72ch] text-[12.5px] leading-relaxed text-slate">
              Velocity Verlet against Runge–Kutta 4, measured rather than asserted. These runs execute now, in a background
              thread, using the same engine that drives the 3D view and the same functions the automated tests call.
            </p>
          </div>
          <button onClick={() => setLabOpen(false)} aria-label="Close the lab" className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate hover:bg-raised hover:text-bone"><CloseIcon /></button>
        </header>

        <div className="grid gap-x-8 gap-y-3 border-b border-line px-6 py-4 md:grid-cols-[260px_1fr_1fr]">
          <div>
            <div className="mb-1.5 text-[12.5px] text-slate">Convergence test problem</div>
            <Segmented label="Test problem" value={problem} onChange={setProblem} options={[{ value: 'kepler', label: 'Kepler orbit' }, { value: 'figure8', label: 'Figure-eight' }]} />
          </div>
          <Slider label="Orbit eccentricity" min={0} max={0.9} step={0.05} value={e} onChange={setE} display={e.toFixed(2)} hint="Higher eccentricity means a faster, harder periapsis passage" />
          <Slider label="Length of the long run" min={100} max={3000} step={100} value={periods} onChange={setPeriods} display={`${periods} orbits`} hint="Both integrators get 400 force evaluations per orbit" />
        </div>

        {!view ? (
          <p className="px-6 py-16 text-center text-slate">Running the study…</p>
        ) : (
          <div className={`grid gap-4 p-6 lg:grid-cols-2 ${busy ? 'opacity-60' : ''}`}>
            <Figure
              title="Order of accuracy"
              legend={[
                { label: `Velocity Verlet, fitted slope ${view.cv.fittedOrder.toFixed(2)}`, color: VERLET },
                { label: `RK4, fitted slope ${view.cr.fittedOrder.toFixed(2)}`, color: RK4 },
                { label: 'Exact slopes 2 and 4', color: REF, dash: true },
              ]}
              caption={problem === 'kepler'
                ? <>Position error at a fixed final time against the exact Kepler solution, halving Δt each level. On log–log axes a method of order p is a straight line of slope p: halving the step cuts Verlet’s error by 4 and RK4’s by 16. The fit uses only points above the round-off floor.</>
                : <>The figure-eight has no closed-form solution, so the reference is an RK4 run {`256×`} finer than the coarsest level. This measures self-convergence: the same slopes of 2 and 4 appear on a genuine three-body problem.</>}
            >
              <Chart className="h-full w-full" xLog yLog xLabel="timestep Δt" data={view.conv} series={[
                { label: 'slope 2', color: REF, dash: [5, 5], width: 1.2 }, { label: 'slope 4', color: REF, dash: [2, 4], width: 1.2 },
                { label: 'Verlet', color: VERLET, points: true }, { label: 'RK4', color: RK4, points: true },
              ]} />
            </Figure>

            <Figure
              title="Accuracy per unit of work"
              legend={[{ label: 'Velocity Verlet, 1 force evaluation per step', color: VERLET }, { label: 'RK4, 4 per step', color: RK4 }]}
              caption={<>The same runs plotted against total force evaluations, the real cost. Comparing at equal Δt would flatter RK4, which does four times the work per step. Even on this fair axis RK4 reaches a given short-term accuracy far more cheaply. That is the case for RK4, and the next figure is the case against it.</>}
            >
              <Chart className="h-full w-full" xLog yLog xLabel="force evaluations" data={view.work} series={[{ label: 'Verlet', color: VERLET, points: true }, { label: 'RK4', color: RK4, points: true }]} />
            </Figure>

            <Figure
              title={`Energy error over ${periods} orbits at equal work`}
              legend={[
                { label: `Velocity Verlet, Δt = ${view.dv.dt.toFixed(4)}`, color: VERLET },
                { label: `RK4, Δt = ${view.dr.dt.toFixed(4)}`, color: RK4 },
              ]}
              caption={<>Peak |δE| in the first tenth of the run, then the last tenth. Verlet: {sci(view.vE[0])} then {sci(view.vE[1])}, bounded. RK4: {sci(view.rE[0])} then {sci(view.rE[1])}, a steady drift. Verlet is symplectic: it exactly conserves a slightly perturbed “shadow” energy, so the true energy can only oscillate around it. RK4 conserves nothing of the kind, and its small per-step errors accumulate.</>}
            >
              <Chart className="h-full w-full" yLog xLabel="time (orbital periods)" data={view.drift} series={[{ label: 'Verlet', color: VERLET }, { label: 'RK4', color: RK4 }]} />
            </Figure>

            <Figure
              title="Angular momentum error, same runs"
              legend={[{ label: `Velocity Verlet, peak ${sci(view.vL)}`, color: VERLET }, { label: `RK4, peak ${sci(view.rL)}`, color: RK4 }]}
              caption={<>For forces that act along the line between bodies, each Verlet kick and drift preserves angular momentum exactly, so the only error is double-precision round-off near 10⁻¹⁶ per operation. RK4’s intermediate stages do not have this property.</>}
            >
              <Chart className="h-full w-full" yLog xLabel="time (orbital periods)" data={view.angmom} series={[{ label: 'Verlet', color: VERLET }, { label: 'RK4', color: RK4 }]} />
            </Figure>

            <div className="rounded-lg border border-line bg-void p-4">
              <h3 className="wide mb-2 text-[13px] font-semibold" style={{ color: VERLET }}>Velocity Verlet</h3>
              <OrderTable r={view.cv} />
            </div>
            <div className="rounded-lg border border-line bg-void p-4">
              <h3 className="wide mb-2 text-[13px] font-semibold" style={{ color: RK4 }}>Runge–Kutta 4</h3>
              <OrderTable r={view.cr} />
            </div>

            <p className="text-[12px] leading-relaxed text-dim lg:col-span-2">
              Computed in {res!.ms.toFixed(0)} ms. The long runs always use the Kepler orbit, because it is the case with an exact
              answer. Error ratios approach 4 and 16 as Δt shrinks; RK4’s last ratios fall away once its error meets the
              round-off floor near 10⁻¹², and those points are left out of the fit.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
