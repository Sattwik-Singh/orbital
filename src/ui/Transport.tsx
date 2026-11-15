import { rt } from '../state/sim';
import { SPEEDS, useStore } from '../state/store';
import { useLive } from './useLive';
import { IconButton } from './controls';
import { PauseIcon, PlayIcon, ResetIcon, StepIcon, TargetIcon } from './icons';
import { num } from './format';

/** Play/pause/step/reset and speed, floating at the bottom of the viewport. */
export function Transport() {
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const { togglePlay, stepOnce, reset, setSpeed, recenter } = useStore.getState();
  const i = SPEEDS.indexOf(speed);
  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-line bg-ink/90 p-1 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur">
      <IconButton onClick={reset} label="Reset to initial conditions (R)"><ResetIcon /></IconButton>
      <IconButton onClick={stepOnce} label="Advance one timestep (.)"><StepIcon /></IconButton>
      <button
        onClick={togglePlay} aria-label={playing ? 'Pause (Space)' : 'Play (Space)'} title={playing ? 'Pause (Space)' : 'Play (Space)'}
        className="grid h-8 w-10 place-items-center rounded-md bg-bone text-void hover:bg-white"
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="mx-1 h-5 w-px bg-line" />
      <button onClick={() => setSpeed(SPEEDS[Math.max(0, i - 1)])} disabled={i <= 0} aria-label="Slower" className="h-8 w-6 rounded-md text-slate hover:bg-raised hover:text-bone">−</button>
      <span className="num narrow w-12 text-center text-[12.5px] text-bone" title="Simulation speed">{speed < 1 ? `1/${1 / speed}` : speed}×</span>
      <button onClick={() => setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, i + 1)])} disabled={i >= SPEEDS.length - 1} aria-label="Faster" className="h-8 w-6 rounded-md text-slate hover:bg-raised hover:text-bone">+</button>
      <div className="mx-1 h-5 w-px bg-line" />
      <IconButton onClick={recenter} label="Re-frame the camera"><TargetIcon /></IconButton>
    </div>
  );
}

/** Simulation clock and loop health, top-left of the viewport. */
export function Clock() {
  const live = useLive(() => {
    const sc = rt.scenario;
    return {
      t: rt.state.t, steps: rt.steps, behind: rt.fallingBehind && rt.playing,
      date: sc.formatTime ? sc.formatTime(rt.state.t) : null, unit: sc.units.time,
      rate: rt.lastFrameSteps, n: rt.state.n,
    };
  }, 10);
  return (
    <div className="pointer-events-none select-none">
      <div className="num narrow text-[26px] font-light leading-none text-bone">
        {live.date ?? `t = ${live.t.toFixed(live.t < 100 ? 3 : 1)}`}
      </div>
      <div className="num narrow mt-1.5 flex gap-3 text-[11.5px] text-slate">
        {live.date && <span>day {num(live.t, 6)}</span>}
        <span>step {live.steps.toLocaleString('en-US')}</span>
        <span>{live.n} {live.n === 1 ? 'body' : 'bodies'}</span>
      </div>
      {live.behind && (
        <div className="mt-1.5 text-[11.5px] text-coral">
          Running slower than requested: this speed needs more steps per frame than the browser can do.
        </div>
      )}
    </div>
  );
}
