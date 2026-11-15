import { useEffect, useState, type ReactNode } from 'react';
import type uPlot from 'uplot';
import { Chart, type ChartSeries } from './Chart';
import { useLive } from './useLive';
import { rt } from '../state/sim';
import { useStore } from '../state/store';
import { num, sci } from './format';

const VERLET = '#e8b45a', RK4 = '#7fb2e5', TEAL = '#6fd0c0', VIOLET = '#a99cf5', CORAL = '#ef8a6b', BONE = '#e9e6df';
const PROBE_COLORS = [BONE, TEAL, VERLET, CORAL, VIOLET];
/** Double-precision round-off floor, so log axes have something to show for an exact zero. */
const FLOOR = 1e-17;

const slice = (a: Float64Array, n: number) => Array.from(a.subarray(0, n));
const floored = (a: Float64Array, n: number) => Array.from(a.subarray(0, n), (v) => (Number.isFinite(v) ? Math.max(Math.abs(v), FLOOR) : null));

function Panel({ title, legend, aside, children }: { title: string; legend?: ChartSeries[]; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col border-l border-line first:border-l-0">
      <div className="shrink-0 px-3.5 pt-2.5">
        <div className="flex items-center gap-3">
          <h3 className="wide shrink-0 text-[11.5px] font-semibold text-bone">{title}</h3>
          <div className="ml-auto shrink-0 text-[11px] text-slate">{aside}</div>
        </div>
        <div className="mt-1 flex h-4 min-w-0 items-center gap-3 overflow-hidden">
          {legend?.map((s) => (
            <span key={s.label} className="flex shrink-0 items-center gap-1.5 text-[11px] text-slate">
              <i className="inline-block h-[2px] w-3" style={{ background: s.color }} />{s.label}
            </span>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 pb-1 pl-1">{children}</div>
    </div>
  );
}

function Empty() {
  return <p className="grid h-full place-items-center pb-4 text-[12px] text-dim">Press play to start recording.</p>;
}

type Third = 'probe' | 'divergence' | 'energies';

export function ChartsStrip() {
  const integrator = useStore((s) => s.integrator);
  const experimentId = useStore((s) => s.experimentId);
  const structure = useStore((s) => s.structure);
  const [third, setThird] = useState<Third>('energies');

  const hasProbe = useLive(() => rt.recorder.probes.length > 0, 2);
  const hasTwin = useLive(() => rt.shadowDelta > 0, 2);
  useEffect(() => {
    setThird(rt.recorder.probes.length ? 'probe' : rt.shadowDelta > 0 ? 'divergence' : 'energies');
  }, [experimentId]);
  const active: Third = (third === 'probe' && !hasProbe) || (third === 'divergence' && !hasTwin) ? 'energies' : third;

  const live = useLive(() => {
    const r = rt.recorder;
    const n = r.length;
    const t = slice(r.t, n);
    const energy: uPlot.AlignedData = [t, slice(r.dE, n)];
    const momentum: uPlot.AlignedData = [t, floored(r.dP, n), floored(r.dL, n)];
    let extra: uPlot.AlignedData;
    if (active === 'probe') extra = [t, ...r.probeValues.map((v) => slice(v, n))];
    else if (active === 'divergence') extra = [t, floored(r.sep, n)];
    else extra = [t, slice(r.kinetic, n), slice(r.potential, n), slice(r.energy, n)];
    return {
      energy, momentum, extra,
      dE: n ? r.dE[n - 1] : 0, maxDE: r.maxAbsDE, fallback: r.usesFallbackScale,
      E: r.latest.energy,
      merges: rt.events.filter((e) => e.kind === 'merge').map((e) => e.t),
      edits: rt.events.filter((e) => e.kind !== 'merge').map((e) => e.t),
      empty: n < 2,
      probes: r.probes.map((p) => ({ label: p.label, log: !!p.log })),
      sep: n ? r.sep[n - 1] : NaN,
    };
  }, 6, [active, structure]);

  const integColor = integrator === 'verlet' ? VERLET : RK4;
  const probeSeries: ChartSeries[] = live.probes.map((p, i) => ({ label: p.label, color: PROBE_COLORS[i % PROBE_COLORS.length] }));
  const extraSeries: ChartSeries[] =
    active === 'probe' ? probeSeries
      : active === 'divergence' ? [{ label: 'Distance to twin started 10⁻⁶ away', color: CORAL }]
        : [{ label: 'Kinetic', color: TEAL }, { label: 'Potential', color: VIOLET }, { label: 'Total', color: BONE }];
  const extraLog = active === 'divergence' || (active === 'probe' && live.probes.length > 0 && live.probes.every((p) => p.log));
  const extraOk = live.extra.length === extraSeries.length + 1;

  const tabs: { id: Third; label: string; on: boolean }[] = [
    { id: 'probe', label: 'Probe', on: hasProbe },
    { id: 'divergence', label: 'Divergence', on: hasTwin },
    { id: 'energies', label: 'Energies', on: true },
  ];

  return (
    <div className="flex h-full">
      <Panel
        title="Energy error"
        legend={[{ label: `δE = (E − E₀) / ${live.fallback ? '(T₀ + |U₀|)' : '|E₀|'}, ${integrator === 'verlet' ? 'Velocity Verlet' : 'RK4'}`, color: integColor }]}
        aside={<span className="num narrow flex gap-3"><span>now {sci(live.dE, 2)}</span><span>peak {sci(live.maxDE, 2)}</span></span>}
      >
        {live.empty ? <Empty /> : <Chart className="h-full w-full" data={live.energy} series={[{ label: 'δE', color: integColor }]} markers={[...live.merges, ...live.edits]} />}
      </Panel>
      <div className="hidden min-w-0 flex-1 md:flex">
        <Panel
          title="Momentum error"
          legend={[{ label: 'Linear |δP|', color: TEAL }, { label: 'Angular |δL|', color: VIOLET }]}
        >
          {live.empty ? <Empty /> : <Chart className="h-full w-full" yLog data={live.momentum} series={[{ label: '|δP|', color: TEAL }, { label: '|δL|', color: VIOLET }]} markers={live.merges} />}
        </Panel>
      </div>
      <div className="hidden min-w-0 flex-1 xl:flex">
        <Panel
          title={active === 'probe' ? 'Probe' : active === 'divergence' ? 'Divergence' : 'Energies'}
          legend={extraSeries}
          aside={
            <span className="flex gap-0.5">
              {tabs.filter((t) => t.on).map((t) => (
                <button
                  key={t.id} onClick={() => setThird(t.id)}
                  className={`rounded px-1.5 py-0.5 text-[11px] ${active === t.id ? 'bg-raised text-bone' : 'text-slate hover:text-bone'}`}
                >{t.label}</button>
              ))}
            </span>
          }
        >
          {live.empty ? <Empty /> : extraOk && <Chart key={active + extraSeries.length} className="h-full w-full" yLog={extraLog} data={live.extra} series={extraSeries} markers={live.merges} />}
        </Panel>
      </div>
      <span className="sr-only">Total energy {num(live.E)}</span>
    </div>
  );
}
