import { useMemo } from 'react';
import { stateToElements, orbitalPeriod, type Vec3 } from '../physics';
import { rt } from '../state/sim';
import { DT_MULTIPLIERS, useStore } from '../state/store';
import { NumberField, Section, Segmented, Toggle } from './controls';
import { PlusIcon, TrashIcon } from './icons';
import { useLive } from './useLive';
import { num, sci, signed } from './format';

const VERLET = '#e8b45a', RK4 = '#7fb2e5';
const NEW_COLORS = ['#a99cf5', '#e58fb1', '#a5d27a', '#6fd0c0', '#ef8a6b', '#7fb2e5'];

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportState() {
  download(`orbital-${useStore.getState().experimentId}-state.json`, JSON.stringify(rt.snapshot(), null, 2), 'application/json');
}

function exportDiagnostics() {
  const r = rt.recorder;
  const head = ['t', 'kinetic', 'potential', 'energy', 'rel_energy_error', 'rel_momentum_error', 'rel_angular_momentum_error', ...r.probes.map((p) => `"${p.label}"`)];
  const lines = [head.join(',')];
  for (let i = 0; i < r.length; i++) {
    lines.push([r.t[i], r.kinetic[i], r.potential[i], r.energy[i], r.dE[i], r.dP[i], r.dL[i], ...r.probeValues.map((v) => v[i])].join(','));
  }
  download(`orbital-${useStore.getState().experimentId}-diagnostics.csv`, lines.join('\n') + '\n', 'text/csv');
}

function addBody() {
  const s = rt.state;
  const ext = rt.scenario.extent;
  let M = 0;
  for (let i = 0; i < s.n; i++) M += s.mass[i];
  const k = rt.meta.length;
  const ang = 2.4 * k;
  const r = ext * 0.62;
  const v = Math.sqrt((s.G * M) / r); // circular speed about the total mass
  const id = rt.addBody(
    { mass: M * 1e-4, pos: [r * Math.cos(ang), r * Math.sin(ang), 0], vel: [-v * Math.sin(ang), v * Math.cos(ang), 0] },
    { name: `Body ${k + 1}`, color: NEW_COLORS[k % NEW_COLORS.length], kind: 'body', radius: ext * 0.022, physRadius: 0 },
  );
  useStore.getState().syncStructure();
  useStore.getState().select(id);
}

function removeBody(id: number) {
  const i = rt.meta.findIndex((m) => m.id === id);
  if (i < 0) return;
  rt.removeBody(i);
  useStore.getState().syncStructure();
}

export function RightPanel() {
  const integrator = useStore((s) => s.integrator);
  const dtMul = useStore((s) => s.dtMul);
  const show = useStore((s) => s.show);
  const frameId = useStore((s) => s.frameId);
  const selectedId = useStore((s) => s.selectedId);
  const structure = useStore((s) => s.structure);
  const { setIntegrator, setDtMul, toggleShow, setFrame, select } = useStore.getState();
  const meta = useMemo(() => rt.meta.map((m) => ({ ...m })), [structure]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = useLive(() => ({
    dt: rt.dt, eps: rt.state.softening, G: rt.state.G, units: rt.scenario.units,
    stepsPerSec: (rt.timeScale * rt.speed) / rt.dt, twin: rt.shadowDelta > 0, hasTwinNow: !!rt.shadow,
    events: rt.events.slice(-4).reverse(), masses: Array.from(rt.state.mass),
  }), 4, [structure]);
  const i = DT_MULTIPLIERS.indexOf(dtMul);
  const dimensionless = live.units.length === '';

  return (
    <div className="scroll flex h-full flex-col">
      <Section title="Numerical method">
        <Segmented
          label="Integrator" value={integrator} onChange={setIntegrator}
          options={[{ value: 'verlet', label: 'Velocity Verlet', color: VERLET }, { value: 'rk4', label: 'Runge–Kutta 4', color: RK4 }]}
        />
        <p className="mt-2 text-[11.5px] leading-relaxed text-slate">
          {integrator === 'verlet'
            ? 'Second order, symplectic, time-reversible. One force evaluation per step. Energy error stays bounded.'
            : 'Fourth order, not symplectic. Four force evaluations per step. More accurate per step, but energy drifts.'}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[12.5px] text-slate">Timestep Δt</span>
          <span className="flex items-center gap-1">
            <button onClick={() => setDtMul(DT_MULTIPLIERS[i - 1])} disabled={i <= 0} aria-label="Halve the timestep" className="h-6 w-6 rounded border border-line text-slate hover:border-line-strong hover:text-bone">÷2</button>
            <span className="num narrow w-[92px] text-center text-[12.5px] text-bone">{sci(live.dt, 2)}{live.units.time && ` ${live.units.time}`}</span>
            <button onClick={() => setDtMul(DT_MULTIPLIERS[i + 1])} disabled={i >= DT_MULTIPLIERS.length - 1} aria-label="Double the timestep" className="h-6 w-6 rounded border border-line text-slate hover:border-line-strong hover:text-bone">×2</button>
          </span>
        </div>
        <dl className="num narrow mt-2.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px]">
          <dt className="text-slate">Steps per second</dt><dd className="text-right text-bone">{Math.round(live.stepsPerSec).toLocaleString('en-US')}</dd>
          <dt className="text-slate">Softening ε</dt><dd className="text-right text-bone">{live.eps === 0 ? '0 (exact Newtonian)' : num(live.eps)}</dd>
          <dt className="text-slate">Units</dt><dd className="text-right text-bone">{dimensionless ? 'dimensionless, G = 1' : `${live.units.length}, ${live.units.time}, ${live.units.mass}`}</dd>
        </dl>
      </Section>

      <Section
        title={`Bodies (${meta.length})`}
        aside={
          <button onClick={addBody} disabled={meta.length >= 60} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-slate hover:bg-raised hover:text-bone">
            <PlusIcon /> Add body
          </button>
        }
      >
        <ul className="scroll -mx-2 max-h-[190px]">
          {meta.map((m, idx) => {
            const on = m.id === selectedId;
            return (
              <li key={m.id}>
                <button
                  onClick={() => select(on ? null : m.id)} aria-pressed={on}
                  className={`flex w-full items-center gap-2 rounded-md px-2.5 py-[5px] text-left ${on ? 'bg-raised' : 'hover:bg-raised/60'}`}
                >
                  <i className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: m.color }} />
                  <span className={`min-w-0 flex-1 truncate text-[12.5px] ${on ? 'text-bone' : 'text-slate'}`}>{m.name}</span>
                  <span className="num narrow shrink-0 text-[11.5px] text-dim">m = {num(live.masses[idx] ?? NaN, 3)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      {selectedId !== null && <Inspector id={selectedId} key={selectedId} />}

      <Section title="View">
        <div className="mb-2 flex items-center justify-between gap-2">
          <label htmlFor="frame" className="text-[12.5px] text-slate">Reference frame</label>
          <select
            id="frame" value={frameId ?? ''} onChange={(e) => setFrame(e.target.value === '' ? null : Number(e.target.value))}
            className="max-w-[150px] rounded border border-line bg-void px-1.5 py-1 text-[12px] text-bone"
          >
            <option value="">Barycentre (inertial)</option>
            {meta.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <Toggle on={show.trails} onChange={() => toggleShow('trails')}>Orbital trails</Toggle>
        <Toggle on={show.labels} onChange={() => toggleShow('labels')}>Labels</Toggle>
        <Toggle on={show.grid} onChange={() => toggleShow('grid')}>Reference grid and barycentre</Toggle>
        <Toggle on={show.trueScale} onChange={() => toggleShow('trueScale')}>True-scale radii</Toggle>
        {live.twin && <Toggle on={show.twin} onChange={() => toggleShow('twin')}>Twin system (started 10⁻⁶ away)</Toggle>}
        {!show.trueScale
          ? <p className="mt-1.5 text-[11px] text-dim">Body sizes are exaggerated for visibility. Gravity uses masses only.</p>
          : <p className="mt-1.5 text-[11px] text-dim">Radii are to scale with the distances. Dots mark bodies too small to see.</p>}
      </Section>

      {live.events.length > 0 && (
        <Section title="Event log">
          <ul className="space-y-1.5">
            {live.events.map((e) => (
              <li key={e.step + e.label} className="text-[12px] text-slate">
                <span className="num narrow text-dim">t = {num(e.t, 4)}</span>{' '}
                <span className="text-bone">{e.label}</span>
                {e.kineticChange !== undefined && <span className="num narrow block text-[11px] text-dim">ΔT = {sci(e.kineticChange, 2)} dissipated, momentum conserved</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Export">
        <div className="flex gap-2">
          <button onClick={exportState} className="flex-1 rounded-md border border-line px-2 py-1.5 text-[12px] text-slate hover:border-line-strong hover:text-bone">State as JSON</button>
          <button onClick={exportDiagnostics} className="flex-1 rounded-md border border-line px-2 py-1.5 text-[12px] text-slate hover:border-line-strong hover:text-bone">Diagnostics as CSV</button>
        </div>
      </Section>
    </div>
  );
}

function Inspector({ id }: { id: number }) {
  const live = useLive(() => {
    const i = rt.meta.findIndex((m) => m.id === id);
    if (i < 0) return null;
    const s = rt.state;
    const acc = rt.currentAcc();
    const v3 = (a: Float64Array): Vec3 => [a[3 * i], a[3 * i + 1], a[3 * i + 2]];
    const pos = v3(s.pos), vel = v3(s.vel), a = v3(acc);
    // Osculating orbit about the most massive other body
    let p = -1;
    for (let j = 0; j < s.n; j++) if (j !== i && (p < 0 || s.mass[j] > s.mass[p])) p = j;
    let orbit: null | { about: string; a: number; e: number; period: number; bound: boolean; r: number } = null;
    if (p >= 0 && s.mass[p] >= s.mass[i]) {
      const r: Vec3 = [pos[0] - s.pos[3 * p], pos[1] - s.pos[3 * p + 1], pos[2] - s.pos[3 * p + 2]];
      const v: Vec3 = [vel[0] - s.vel[3 * p], vel[1] - s.vel[3 * p + 1], vel[2] - s.vel[3 * p + 2]];
      const mu = s.G * (s.mass[i] + s.mass[p]);
      const rn = Math.hypot(...r);
      if (rn > 0 && mu > 0) {
        const eps = 0.5 * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) - mu / rn;
        const el = stateToElements(r, v, mu);
        orbit = { about: rt.meta[p].name, a: el.a, e: el.e, period: eps < 0 ? orbitalPeriod(el.a, mu) : NaN, bound: eps < 0, r: rn };
      }
    }
    return { i, meta: rt.meta[i], mass: s.mass[i], pos, vel, a, speed: Math.hypot(...vel), orbit, tu: rt.scenario.units.time, lu: rt.scenario.units.length };
  }, 8, [id]);
  if (!live) return null;
  const { i, meta } = live;
  const edit = (patch: { mass?: number; pos?: Vec3; vel?: Vec3 }) => rt.editBody(i, patch);
  const setC = (v: Vec3, k: number, x: number): Vec3 => { const o: Vec3 = [...v]; o[k] = x; return o; };
  const axes = ['x', 'y', 'z'];

  return (
    <Section
      title="Selected body"
      aside={
        <button onClick={() => removeBody(id)} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] text-slate hover:bg-raised hover:text-coral">
          <TrashIcon /> Remove
        </button>
      }
    >
      <div className="mb-2.5 flex items-center gap-2">
        <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: meta.color }} />
        <span className="wide text-[14px] font-semibold text-bone">{meta.name}</span>
      </div>
      <div className="grid grid-cols-[52px_1fr_1fr_1fr] items-center gap-x-1.5 gap-y-1.5 text-[12px]">
        <span className="text-slate">Mass</span>
        <div className="col-span-3"><NumberField label="Mass" value={live.mass} onCommit={(v) => v > 0 && edit({ mass: v })} /></div>
        <span />
        {axes.map((a) => <span key={a} className="text-center text-[11px] text-dim">{a}</span>)}
        <span className="text-slate">Position</span>
        {axes.map((a, k) => <NumberField key={a} label={`Position ${a}`} value={live.pos[k]} onCommit={(v) => edit({ pos: setC(live.pos, k, v) })} />)}
        <span className="text-slate">Velocity</span>
        {axes.map((a, k) => <NumberField key={a} label={`Velocity ${a}`} value={live.vel[k]} onCommit={(v) => edit({ vel: setC(live.vel, k, v) })} />)}
        <span className="text-slate">Accel.</span>
        {axes.map((a, k) => <span key={a} className="num narrow truncate px-1.5 text-right text-slate">{signed(live.a[k], 3)}</span>)}
      </div>
      <dl className="num narrow mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px]">
        <dt className="text-slate">Speed</dt><dd className="text-right text-bone">{num(live.speed)}</dd>
        {live.orbit && (
          <>
            <dt className="text-slate">Distance from {live.orbit.about}</dt><dd className="text-right text-bone">{num(live.orbit.r)}</dd>
            <dt className="text-slate">Two-body orbit about {live.orbit.about}</dt>
            <dd className={`text-right ${live.orbit.bound ? 'text-bone' : 'text-coral'}`}>{live.orbit.bound ? 'bound' : 'unbound'}</dd>
            <dt className="text-slate">Eccentricity</dt><dd className="text-right text-bone">{num(live.orbit.e, 4)}</dd>
            {live.orbit.bound && (
              <>
                <dt className="text-slate">Semi-major axis</dt><dd className="text-right text-bone">{num(live.orbit.a)}</dd>
                <dt className="text-slate">Period</dt><dd className="text-right text-bone">{num(live.orbit.period)}{live.tu && ` ${live.tu}`}</dd>
              </>
            )}
          </>
        )}
      </dl>
      <p className="mt-2 text-[11px] leading-relaxed text-dim">
        Edit any field and press Enter. Orbit values are the instantaneous two-body fit and vary when other bodies perturb it.
      </p>
    </Section>
  );
}
