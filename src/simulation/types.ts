import type { BodyInit, IntegratorName, SystemState } from '../physics';

export type BodyKind = 'star' | 'planet' | 'probe' | 'body';

/** Presentation metadata for a body. Never read by the physics core. */
export interface BodyMeta {
  id: number;
  name: string;
  color: string;
  kind: BodyKind;
  /** Display radius in simulation length units (exaggerated for visibility). */
  radius: number;
  /** Physical radius in simulation length units (collisions, true-scale view). */
  physRadius: number;
}

export type ScenarioBody = BodyInit & Partial<Omit<BodyMeta, 'id'>> & { name: string };

/** A scalar measured from the live state and plotted in the Probe chart. */
export interface Probe {
  label: string;
  unit?: string;
  /** Plot on a log axis (values must be positive). */
  log?: boolean;
  /** True if the probe stays meaningful when bodies are added, removed or merged. */
  structural?: boolean;
  /** Probes without `structural` refer to the scenario's original bodies and are dropped on edits. */
  fn: (s: SystemState) => number;
}

export interface Scenario {
  bodies: ScenarioBody[];
  G: number;
  softening: number;
  dt: number;
  /** Simulation time advanced per wall-clock second at 1× speed. */
  timeScale: number;
  integrator: IntegratorName;
  collisions: boolean;
  trail: { interval: number; length: number };
  /** Radius (simulation units) the camera should frame. */
  extent: number;
  units: { length: string; time: string; mass: string };
  probes?: Probe[];
  /** If set, a twin system displaced by this amount is integrated alongside. */
  shadowDelta?: number;
  /** Formats simulation time for display (e.g. as a calendar date). */
  formatTime?: (t: number) => string;
  /** Camera elevation in degrees above the orbital plane. */
  elevation?: number;
}

export type ParamDef =
  | { key: string; label: string; type: 'range'; min: number; max: number; step: number; default: number; format?: (v: number) => string; hint?: string }
  | { key: string; label: string; type: 'choice'; options: { value: number; label: string }[]; default: number; hint?: string };

export interface ExperimentDef {
  id: string;
  index: string;
  title: string;
  tagline: string;
  /** What to look for — written for a student. */
  description: string;
  /** Honest notes on sources, assumptions and simplifications. */
  notes: string[];
  params: ParamDef[];
  build: (p: Record<string, number>) => Scenario;
}

export interface SimEvent {
  t: number;
  step: number;
  kind: 'merge' | 'edit' | 'info';
  label: string;
  /**
   * Change in the tracked total energy T + U caused by the event. For a merge
   * this is bookkeeping, not conservation failure: kinetic energy of relative
   * motion is dissipated (ΔT ≤ 0) and the pair's mutual potential energy
   * leaves the point-mass accounting (ΔU > 0).
   */
  energyChange?: number;
  /** Kinetic energy change; ≤ 0 for a merge (dissipated as heat). */
  kineticChange?: number;
}
