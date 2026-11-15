import {
  cloneSystem, computeAccelerations, computeDiagnostics, createIntegrator, createSystem,
  findCollision, mergeBodies, mergedRadius, toCenterOfMassFrame, withBodyAdded, withBodyRemoved,
  type BodyInit, type Integrator, type IntegratorName, type SystemState, type Vec3,
} from '../physics';
import { Recorder } from './recorder';
import { TrailBuffer } from './trails';
import type { BodyMeta, Scenario, SimEvent } from './types';

export interface RuntimeOptions {
  /** Hard cap on physics steps per rendered frame. */
  maxStepsPerFrame?: number;
  /** Wall-clock budget per frame in ms (0 disables; tests disable it for determinism). */
  frameBudgetMs?: number;
}

/**
 * Owns the live simulation: the physics state, the fixed-timestep loop, the
 * diagnostics recorder, trails and the event log.
 *
 * Fixed timestep + accumulator: rendering hands us however much wall-clock
 * time passed since the last frame; we convert it to simulation time, bank it
 * in an accumulator and spend it in whole steps of exactly `dt`. The physics
 * therefore never sees the frame rate — the state after N steps is a pure
 * function of (initial state, integrator, dt, N).
 */
export class SimulationRuntime {
  state!: SystemState;
  meta: BodyMeta[] = [];
  integrator: Integrator = createIntegrator('verlet');
  dt = 0.001;
  timeScale = 1;
  speed = 1;
  playing = false;
  collisions = false;

  steps = 0;
  /** Banked simulation time not yet integrated. */
  accumulator = 0;
  /** True when the last frame hit the step/time cap (simulating slower than requested). */
  fallingBehind = false;
  /** Steps taken during the most recent frame. */
  lastFrameSteps = 0;

  shadow: SystemState | null = null;
  private shadowIntegrator: Integrator = createIntegrator('verlet');
  shadowDelta = 0;

  recorder = new Recorder();
  trails = new TrailBuffer(0, 1);
  trailEvery = 1;
  events: SimEvent[] = [];
  scenario!: Scenario;

  /** Bumped whenever the set of bodies changes (render layer rebuilds meshes). */
  structureVersion = 0;
  /** Bumped on any discontinuous change (load, reset, edit). */
  epoch = 0;

  private initial!: { state: SystemState; meta: BodyMeta[] };
  private nextId = 1;
  private readonly maxSteps: number;
  private readonly budgetMs: number;
  private accScratch = new Float64Array(0);

  constructor(opts: RuntimeOptions = {}) {
    this.maxSteps = opts.maxStepsPerFrame ?? 20_000;
    this.budgetMs = opts.frameBudgetMs ?? 10;
  }

  // ── Loading ────────────────────────────────────────────────────────────

  load(scenario: Scenario): void {
    this.scenario = scenario;
    const bodies: BodyInit[] = scenario.bodies.map((b) => ({ mass: b.mass, pos: b.pos, vel: b.vel }));
    const state = createSystem(bodies, { G: scenario.G, softening: scenario.softening });
    toCenterOfMassFrame(state);
    computeAccelerations(state);
    this.nextId = 1;
    const meta: BodyMeta[] = scenario.bodies.map((b) => ({
      id: this.nextId++,
      name: b.name,
      color: b.color ?? '#d9dde5',
      kind: b.kind ?? 'body',
      radius: b.radius ?? scenario.extent * 0.02,
      physRadius: b.physRadius ?? 0,
    }));
    this.initial = { state: cloneSystem(state), meta: meta.map((m) => ({ ...m })) };
    this.dt = scenario.dt;
    this.timeScale = scenario.timeScale;
    this.collisions = scenario.collisions;
    this.integrator = createIntegrator(scenario.integrator);
    this.shadowDelta = scenario.shadowDelta ?? 0;
    this.speed = 1;
    this.restore();
  }

  /** Return to the initial conditions of the loaded scenario (including edits made at t = 0). */
  reset(): void {
    this.restore();
  }

  private restore(): void {
    this.state = cloneSystem(this.initial.state);
    this.meta = this.initial.meta.map((m) => ({ ...m }));
    this.steps = 0;
    this.accumulator = 0;
    this.fallingBehind = false;
    this.events = [];
    this.setupShadow();
    this.trailEvery = Math.max(1, Math.round(this.scenario.trail.interval / this.dt));
    this.trails = new TrailBuffer(this.state.n, this.scenario.trail.length);
    this.trails.push(this.state);
    this.recorder.reset(this.state, this.scenario.probes ?? [], this.defaultSampleEvery(), this.shadow);
    this.structureVersion++;
    this.epoch++;
  }

  private defaultSampleEvery(): number {
    // ≈ 30 diagnostic samples per wall-clock second at 1× speed.
    return Math.max(1, Math.round(this.timeScale / (this.dt * 30)));
  }

  private setupShadow(): void {
    if (this.shadowDelta > 0 && this.state.n > 0) {
      this.shadow = cloneSystem(this.state);
      this.shadow.pos[0] += this.shadowDelta;
      computeAccelerations(this.shadow);
      this.shadowIntegrator = createIntegrator(this.integrator.name);
    } else {
      this.shadow = null;
    }
  }

  // ── Time stepping ──────────────────────────────────────────────────────

  /** Advance by wall-clock seconds (called once per rendered frame). Returns steps taken. */
  advance(wallSeconds: number): number {
    if (!this.playing) { this.lastFrameSteps = 0; return 0; }
    // Clamp long frames (tab was in the background) instead of trying to catch up.
    const wall = Math.min(wallSeconds, 0.1);
    return this.advanceSimTime(wall * this.timeScale * this.speed);
  }

  /** Bank simulation time and spend it in whole fixed steps. */
  advanceSimTime(simTime: number): number {
    this.accumulator += simTime;
    // The tiny tolerance stops round-off in the accumulator from costing a step.
    let n = Math.floor(this.accumulator / this.dt + 1e-9);
    if (n <= 0) { this.lastFrameSteps = 0; return 0; }
    let capped = false;
    if (n > this.maxSteps) { n = this.maxSteps; capped = true; }
    const start = this.budgetMs > 0 ? performance.now() : 0;
    let done = 0;
    while (done < n) {
      this.stepOnce();
      done++;
      if (this.budgetMs > 0 && (done & 63) === 0 && performance.now() - start > this.budgetMs) {
        capped = done < n;
        break;
      }
    }
    // If we could not keep up, discard the backlog rather than spiral.
    this.accumulator = capped ? 0 : this.accumulator - done * this.dt;
    this.fallingBehind = capped;
    this.lastFrameSteps = done;
    return done;
  }

  /** Exactly one physics step, plus bookkeeping. */
  stepOnce(): void {
    this.integrator.step(this.state, this.dt);
    if (this.shadow) this.shadowIntegrator.step(this.shadow, this.dt);
    this.steps++;
    if (this.collisions) this.resolveCollisions();
    if (this.steps % this.trailEvery === 0) this.trails.push(this.state);
    this.recorder.maybeSample(this.steps, this.state, this.shadow);
  }

  private resolveCollisions(): void {
    const radii = this.meta.map((m) => m.physRadius);
    let pair = findCollision(this.state, radii);
    while (pair) {
      const [i, j] = pair;
      const before = computeDiagnostics(this.state);
      this.state = mergeBodies(this.state, i, j);
      const after = computeDiagnostics(this.state);
      const a = this.meta[i], b = this.meta[j];
      const heavier = a.physRadius >= b.physRadius ? a : b;
      this.meta[i] = {
        ...heavier,
        id: a.id,
        name: heavier.name,
        radius: mergedRadius(a.radius, b.radius),
        physRadius: mergedRadius(a.physRadius, b.physRadius),
      };
      this.meta.splice(j, 1);
      radii[i] = this.meta[i].physRadius;
      radii.splice(j, 1);
      this.trails = this.trails.without(j);
      this.shadow = null;
      this.recorder.shiftBaseline(before, after);
      this.recorder.dropProbes();
      this.events.push({
        t: this.state.t, step: this.steps, kind: 'merge',
        label: `${a.name} + ${b.name} merged`,
        energyChange: after.energy - before.energy, kineticChange: after.kinetic - before.kinetic,
      });
      this.structureVersion++;
      pair = findCollision(this.state, radii);
    }
  }

  // ── Settings ───────────────────────────────────────────────────────────

  setIntegrator(name: IntegratorName): void {
    if (name === this.integrator.name) return;
    this.integrator = createIntegrator(name);
    this.note(`Switched to ${this.integrator.label}`);
    computeAccelerations(this.state); // Verlet needs a(x_n) to start
    if (this.shadow) {
      this.shadowIntegrator = createIntegrator(name);
      computeAccelerations(this.shadow);
    }
  }

  setDt(dt: number): void {
    if (dt !== this.dt) this.note(`Timestep changed to ${dt.toExponential(2)}`);
    this.dt = dt;
    this.trailEvery = Math.max(1, Math.round(this.scenario.trail.interval / dt));
  }

  setSoftening(eps: number): void {
    this.state.softening = eps;
    computeAccelerations(this.state);
    if (this.shadow) { this.shadow.softening = eps; computeAccelerations(this.shadow); }
    this.afterEdit(`softening set to ${eps}`);
  }

  /**
   * Log a change of numerical method made mid-run. The conserved "shadow"
   * energy depends on the integrator and on Δt, so the energy-error curve
   * legitimately shifts at such a change; the marker explains the jump.
   */
  private note(label: string): void {
    if (this.steps > 0) this.events.push({ t: this.state.t, step: this.steps, kind: 'info', label });
  }

  /** Fresh accelerations for display (RK4 leaves state.acc stale). */
  currentAcc(): Float64Array {
    if (this.integrator.leavesAccCurrent) return this.state.acc;
    if (this.accScratch.length !== this.state.acc.length) this.accScratch = new Float64Array(this.state.acc.length);
    const saved = this.state.acc;
    this.state.acc = this.accScratch;
    computeAccelerations(this.state);
    this.state.acc = saved;
    return this.accScratch;
  }

  // ── Editing ────────────────────────────────────────────────────────────

  addBody(init: BodyInit, meta: Omit<BodyMeta, 'id'>): number {
    this.state = withBodyAdded(this.state, init);
    const id = this.nextId++;
    this.meta.push({ ...meta, id });
    this.trails = this.trails.withAdded(init.pos);
    this.structureVersion++;
    this.afterEdit(`${meta.name} added`, true);
    return id;
  }

  removeBody(index: number): void {
    if (index < 0 || index >= this.state.n) return;
    const name = this.meta[index].name;
    this.state = withBodyRemoved(this.state, index);
    this.meta.splice(index, 1);
    this.trails = this.trails.without(index);
    this.structureVersion++;
    this.afterEdit(`${name} removed`, true);
  }

  editBody(index: number, patch: { mass?: number; pos?: Vec3; vel?: Vec3 }): void {
    const s = this.state;
    if (patch.mass !== undefined) s.mass[index] = patch.mass;
    if (patch.pos) s.pos.set(patch.pos, 3 * index);
    if (patch.vel) s.vel.set(patch.vel, 3 * index);
    computeAccelerations(s);
    this.afterEdit(`${this.meta[index].name} edited`, true);
  }

  renameBody(index: number, name: string): void {
    this.meta[index].name = name;
    if (this.steps === 0) this.initial.meta = this.meta.map((m) => ({ ...m }));
  }

  /**
   * An edit is a deliberate discontinuity: conservation errors are measured
   * from the new state onward. Edits made before the first step also become
   * the scenario's new initial conditions (so Reset returns to them).
   */
  private afterEdit(label: string, bodiesChanged = false): void {
    if (bodiesChanged) {
      this.shadow = null;
      this.recorder.dropProbes();
    }
    if (this.steps === 0) {
      this.initial = { state: cloneSystem(this.state), meta: this.meta.map((m) => ({ ...m })) };
      this.recorder.reset(this.state, this.recorder.probes, this.defaultSampleEvery(), this.shadow);
      this.trails.clear();
      this.trails.push(this.state);
    } else {
      this.recorder.rebase(this.state);
      this.events.push({ t: this.state.t, step: this.steps, kind: 'edit', label });
    }
    this.epoch++;
  }

  /** Serializable snapshot of the current state. */
  snapshot() {
    const s = this.state;
    return {
      format: 'orbital-state/1',
      t: s.t, G: s.G, softening: s.softening, dt: this.dt, integrator: this.integrator.name, steps: this.steps,
      bodies: this.meta.map((m, i) => ({
        name: m.name, color: m.color, kind: m.kind, radius: m.radius, physRadius: m.physRadius,
        mass: s.mass[i],
        pos: Array.from(s.pos.subarray(3 * i, 3 * i + 3)),
        vel: Array.from(s.vel.subarray(3 * i, 3 * i + 3)),
      })),
    };
  }
}
