import { EXPERIMENTS, getExperiment } from '../simulation/presets';
import { useStore } from '../state/store';
import { Section, Segmented, Slider } from './controls';

export function LeftPanel() {
  const experimentId = useStore((s) => s.experimentId);
  const params = useStore((s) => s.params);
  const { loadExperiment, setParam } = useStore.getState();
  const def = getExperiment(experimentId);

  return (
    <div className="scroll flex h-full flex-col">
      <Section title="Experiments">
        <ul className="-mx-2 space-y-px">
          {EXPERIMENTS.map((e) => {
            const on = e.id === experimentId;
            return (
              <li key={e.id}>
                <button
                  onClick={() => loadExperiment(e.id)} aria-current={on}
                  className={`relative block w-full rounded-md px-2.5 py-[7px] text-left transition-colors ${on ? 'bg-raised' : 'hover:bg-raised/60'}`}
                >
                  {on && <span className="absolute bottom-2 left-0 top-2 w-[2px] rounded bg-brass" />}
                  <span className={`block text-[13px] font-medium ${on ? 'text-bone' : 'text-slate'}`}>{e.title}</span>
                  {on && <span className="mt-0.5 block text-[11.5px] leading-snug text-slate">{e.tagline}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      {def.params.length > 0 && (
        <Section title="Initial conditions">
          <div className="space-y-1.5">
            {def.params.map((p) =>
              p.type === 'range' ? (
                <Slider
                  key={p.key} label={p.label} min={p.min} max={p.max} step={p.step} value={params[p.key]}
                  onChange={(v) => setParam(p.key, v)} hint={p.hint}
                  display={p.format ? p.format(params[p.key]) : String(Number(params[p.key].toFixed(4)))}
                />
              ) : (
                <div key={p.key} className="py-1">
                  <div className="mb-1.5 text-[12.5px] text-slate">{p.label}</div>
                  <Segmented label={p.label} value={params[p.key]} options={p.options} onChange={(v) => setParam(p.key, v)} />
                </div>
              ),
            )}
          </div>
          <p className="mt-2 text-[11px] text-dim">Changing these restarts the experiment.</p>
        </Section>
      )}

      <Section title="What to look for">
        <p className="text-[12.5px] leading-relaxed text-slate">{def.description}</p>
      </Section>

      <Section title="Sources and assumptions">
        <ul className="space-y-2">
          {def.notes.map((n, i) => (
            <li key={i} className="border-l border-line-strong pl-2.5 text-[12px] leading-relaxed text-slate">{n}</li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
