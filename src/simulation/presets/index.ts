import type { ExperimentDef } from '../types';
import { twoBody } from './twoBody';
import { figureEight } from './figureEight';
import { pythagorean } from './pythagorean';
import { binary } from './binary';
import { solarSystem } from './solarSystem';
import { escapeVelocity } from './escape';
import { slingshot } from './slingshot';
import { accretion } from './accretion';

export const EXPERIMENTS: ExperimentDef[] = [
  twoBody, figureEight, pythagorean, binary, solarSystem, escapeVelocity, slingshot, accretion,
];

export function defaultParams(def: ExperimentDef): Record<string, number> {
  return Object.fromEntries(def.params.map((p) => [p.key, p.default]));
}

export function getExperiment(id: string): ExperimentDef {
  return EXPERIMENTS.find((e) => e.id === id) ?? EXPERIMENTS[0];
}
