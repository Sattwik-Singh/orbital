import type { SystemState } from '../physics';

/**
 * Ring buffer of recent positions for every body, sampled at the same
 * instants for all bodies (so trails can be re-expressed relative to any
 * body — e.g. to view a flyby in the planet's frame).
 */
export class TrailBuffer {
  n = 0;
  capacity: number;
  /** Number of valid samples (≤ capacity). */
  count = 0;
  /** Index where the next sample will be written. */
  head = 0;
  /** data[(body * capacity + slot) * 3 + c] */
  data: Float32Array;

  constructor(n: number, capacity: number) {
    this.n = n;
    this.capacity = capacity;
    this.data = new Float32Array(n * capacity * 3);
  }

  clear(): void {
    this.count = 0;
    this.head = 0;
  }

  push(s: SystemState): void {
    const { capacity, data } = this;
    for (let b = 0; b < this.n; b++) {
      const o = (b * capacity + this.head) * 3;
      data[o] = s.pos[3 * b];
      data[o + 1] = s.pos[3 * b + 1];
      data[o + 2] = s.pos[3 * b + 2];
    }
    this.head = (this.head + 1) % capacity;
    if (this.count < capacity) this.count++;
  }

  /** Slot index of the k-th oldest valid sample (k = 0 is the oldest). */
  slot(k: number): number {
    return (this.head - this.count + k + this.capacity) % this.capacity;
  }

  /** New buffer without body `index` (history of the others is preserved). */
  without(index: number): TrailBuffer {
    const out = new TrailBuffer(this.n - 1, this.capacity);
    out.count = this.count;
    out.head = this.head;
    const row = this.capacity * 3;
    let k = 0;
    for (let b = 0; b < this.n; b++) {
      if (b === index) continue;
      out.data.set(this.data.subarray(b * row, (b + 1) * row), k * row);
      k++;
    }
    return out;
  }

  /** New buffer with one more body (its history starts empty at its current position). */
  withAdded(pos: [number, number, number]): TrailBuffer {
    const out = new TrailBuffer(this.n + 1, this.capacity);
    out.count = this.count;
    out.head = this.head;
    out.data.set(this.data);
    const row = this.capacity * 3;
    for (let sIdx = 0; sIdx < this.capacity; sIdx++) out.data.set(pos, this.n * row + sIdx * 3);
    return out;
  }
}
