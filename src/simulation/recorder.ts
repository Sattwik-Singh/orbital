import {
  computeDiagnostics, conservationScales, type ConservationScales, type Diagnostics, type SystemState, type Vec3,
} from '../physics';
import type { Probe } from './types';

/**
 * Records conservation diagnostics from the live physics state into
 * fixed-capacity buffers. When a buffer fills, every other sample is dropped
 * and the sampling interval doubles, so the full history of an arbitrarily
 * long run is kept at progressively coarser resolution with bounded memory.
 */
export class Recorder {
  static readonly CAPACITY = 2048;

  length = 0;
  sampleEvery: number;

  t = new Float64Array(Recorder.CAPACITY);
  kinetic = new Float64Array(Recorder.CAPACITY);
  potential = new Float64Array(Recorder.CAPACITY);
  energy = new Float64Array(Recorder.CAPACITY);
  /** Relative energy error (E - E0) / E_scale. */
  dE = new Float64Array(Recorder.CAPACITY);
  /** |P - P0| / Σ m|v|. */
  dP = new Float64Array(Recorder.CAPACITY);
  /** |L - L0| / Σ m|r||v|. */
  dL = new Float64Array(Recorder.CAPACITY);
  /** Separation from the shadow twin (NaN when disabled). */
  sep = new Float64Array(Recorder.CAPACITY);
  probeValues: Float64Array[] = [];

  probes: Probe[] = [];
  baseline!: { energy: number; momentum: Vec3; angularMomentum: Vec3 };
  scales!: ConservationScales;
  latest!: Diagnostics;
  /** Running extremes of |δE|, for the readout. */
  maxAbsDE = 0;
  /** True when the energy error is normalised by T0+|U0| instead of |E0|. */
  usesFallbackScale = false;

  constructor(sampleEvery = 1) {
    this.sampleEvery = sampleEvery;
  }

  reset(s: SystemState, probes: Probe[], sampleEvery: number, shadow: SystemState | null): void {
    this.length = 0;
    this.sampleEvery = Math.max(1, sampleEvery);
    this.probes = probes;
    this.probeValues = probes.map(() => new Float64Array(Recorder.CAPACITY));
    this.maxAbsDE = 0;
    this.rebase(s);
    this.sample(s, shadow);
  }

  /** Take the current state as the new conservation reference. */
  rebase(s: SystemState): void {
    const d = computeDiagnostics(s);
    this.baseline = { energy: d.energy, momentum: d.momentum, angularMomentum: d.angularMomentum };
    this.scales = conservationScales(s);
    this.usesFallbackScale = this.scales.energy !== Math.abs(d.energy);
    this.latest = d;
  }

  /**
   * Account for a physical (non-numerical) change of the invariants, e.g. an
   * inelastic merge: shift the baselines by the change so the error curves
   * keep measuring integration error only.
   */
  shiftBaseline(before: Diagnostics, after: Diagnostics): void {
    this.baseline.energy += after.energy - before.energy;
    for (let k = 0; k < 3; k++) {
      this.baseline.momentum[k] += after.momentum[k] - before.momentum[k];
      this.baseline.angularMomentum[k] += after.angularMomentum[k] - before.angularMomentum[k];
    }
  }

  maybeSample(step: number, s: SystemState, shadow: SystemState | null): void {
    if (step % this.sampleEvery === 0) this.sample(s, shadow);
  }

  sample(s: SystemState, shadow: SystemState | null): void {
    if (this.length === Recorder.CAPACITY) this.decimate();
    const d = computeDiagnostics(s);
    this.latest = d;
    const i = this.length++;
    const b = this.baseline;
    this.t[i] = d.t;
    this.kinetic[i] = d.kinetic;
    this.potential[i] = d.potential;
    this.energy[i] = d.energy;
    this.dE[i] = (d.energy - b.energy) / this.scales.energy;
    this.dP[i] = Math.hypot(d.momentum[0] - b.momentum[0], d.momentum[1] - b.momentum[1], d.momentum[2] - b.momentum[2]) / this.scales.momentum;
    this.dL[i] = Math.hypot(
      d.angularMomentum[0] - b.angularMomentum[0],
      d.angularMomentum[1] - b.angularMomentum[1],
      d.angularMomentum[2] - b.angularMomentum[2],
    ) / this.scales.angularMomentum;
    this.maxAbsDE = Math.max(this.maxAbsDE, Math.abs(this.dE[i]));
    if (shadow && shadow.n === s.n) {
      let d2 = 0;
      for (let k = 0; k < 3 * s.n; k++) d2 += (s.pos[k] - shadow.pos[k]) ** 2;
      this.sep[i] = Math.sqrt(d2);
    } else {
      this.sep[i] = NaN;
    }
    for (let p = 0; p < this.probes.length; p++) this.probeValues[p][i] = this.probes[p].fn(s);
  }

  private decimate(): void {
    const all = [this.t, this.kinetic, this.potential, this.energy, this.dE, this.dP, this.dL, this.sep, ...this.probeValues];
    const half = Recorder.CAPACITY / 2;
    for (const a of all) for (let i = 0; i < half; i++) a[i] = a[2 * i];
    this.length = half;
    this.sampleEvery *= 2;
  }

  /** Drop probes that refer to specific bodies (after the body list changed). */
  dropProbes(): void {
    const keep = this.probes.map((p) => p.structural === true);
    this.probeValues = this.probeValues.filter((_, i) => keep[i]);
    this.probes = this.probes.filter((_, i) => keep[i]);
  }
}
