import { create } from 'zustand';
import type { IntegratorName } from '../physics';
import { defaultParams, getExperiment } from '../simulation/presets';
import { rt } from './sim';

export const SPEEDS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32];
export const DT_MULTIPLIERS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16];

interface ShowFlags { trails: boolean; labels: boolean; grid: boolean; trueScale: boolean; twin: boolean }

interface UIState {
  experimentId: string;
  params: Record<string, number>;
  playing: boolean;
  speed: number;
  integrator: IntegratorName;
  dtMul: number;
  selectedId: number | null;
  /** Body id whose rest frame the scene is drawn in; null = barycentric (inertial). */
  frameId: number | null;
  show: ShowFlags;
  panels: { left: boolean; right: boolean; bottom: boolean };
  labOpen: boolean;
  /** Mirrors runtime.structureVersion so React re-renders when bodies change. */
  structure: number;
  /** Bumped when the camera should re-frame the scene. */
  cameraKey: number;

  loadExperiment: (id: string) => void;
  setParam: (key: string, value: number) => void;
  setPlaying: (p: boolean) => void;
  togglePlay: () => void;
  stepOnce: () => void;
  reset: () => void;
  setSpeed: (s: number) => void;
  setIntegrator: (n: IntegratorName) => void;
  setDtMul: (m: number) => void;
  select: (id: number | null) => void;
  setFrame: (id: number | null) => void;
  toggleShow: (k: keyof ShowFlags) => void;
  togglePanel: (k: 'left' | 'right' | 'bottom') => void;
  setFocusMode: (on: boolean) => void;
  setLabOpen: (o: boolean) => void;
  syncStructure: () => void;
  recenter: () => void;
}

function applyScenario(id: string, params: Record<string, number>, integrator: IntegratorName | null, dtMul: number) {
  const sc = getExperiment(id).build(params);
  rt.load(sc);
  if (integrator) rt.setIntegrator(integrator);
  if (dtMul !== 1) { rt.setDt(sc.dt * dtMul); rt.reset(); }
  return sc;
}

const initialId = (() => {
  const h = typeof location !== 'undefined' ? location.hash.replace('#', '') : '';
  return getExperiment(h || 'figure-eight').id;
})();
const narrow = typeof window !== 'undefined' && window.innerWidth < 1100;

export const useStore = create<UIState>((set, get) => ({
  experimentId: initialId,
  params: defaultParams(getExperiment(initialId)),
  playing: true,
  speed: 1,
  integrator: 'verlet',
  dtMul: 1,
  selectedId: null,
  frameId: null,
  show: { trails: true, labels: true, grid: true, trueScale: false, twin: true },
  panels: { left: !narrow, right: !narrow, bottom: true },
  labOpen: false,
  structure: 0,
  cameraKey: 0,

  loadExperiment: (id) => {
    const def = getExperiment(id);
    const params = defaultParams(def);
    const sc = applyScenario(def.id, params, null, 1);
    rt.playing = get().playing;
    if (typeof history !== 'undefined') history.replaceState(null, '', `#${def.id}`);
    set({
      experimentId: def.id, params, integrator: sc.integrator, dtMul: 1, speed: 1,
      selectedId: null, frameId: null, structure: rt.structureVersion, cameraKey: get().cameraKey + 1,
    });
  },
  setParam: (key, value) => {
    const s = get();
    const params = { ...s.params, [key]: value };
    const before = rt.scenario.extent;
    const sc = applyScenario(s.experimentId, params, s.integrator, s.dtMul);
    rt.speed = s.speed;
    rt.playing = s.playing;
    set({
      params, selectedId: null, frameId: null, structure: rt.structureVersion,
      cameraKey: sc.extent !== before ? s.cameraKey + 1 : s.cameraKey,
    });
  },
  setPlaying: (p) => { rt.playing = p; set({ playing: p }); },
  togglePlay: () => get().setPlaying(!get().playing),
  stepOnce: () => { rt.playing = false; rt.stepOnce(); set({ playing: false }); },
  reset: () => {
    rt.reset();
    set({ structure: rt.structureVersion, selectedId: null, frameId: null });
  },
  setSpeed: (speed) => { rt.speed = speed; set({ speed }); },
  setIntegrator: (integrator) => { rt.setIntegrator(integrator); set({ integrator }); },
  setDtMul: (dtMul) => { rt.setDt(rt.scenario.dt * dtMul); set({ dtMul }); },
  select: (selectedId) => set({ selectedId }),
  setFrame: (frameId) => set({ frameId }),
  toggleShow: (k) => set((s) => ({ show: { ...s.show, [k]: !s.show[k] } })),
  togglePanel: (k) => set((s) => ({ panels: { ...s.panels, [k]: !s.panels[k] } })),
  setFocusMode: (on) => set({ panels: { left: !on, right: !on, bottom: !on } }),
  setLabOpen: (labOpen) => set({ labOpen }),
  syncStructure: () => {
    const s = get();
    if (s.structure === rt.structureVersion) return;
    const ids = new Set(rt.meta.map((m) => m.id));
    set({
      structure: rt.structureVersion,
      selectedId: s.selectedId !== null && ids.has(s.selectedId) ? s.selectedId : null,
      frameId: s.frameId !== null && ids.has(s.frameId) ? s.frameId : null,
    });
  },
  recenter: () => set((s) => ({ cameraKey: s.cameraKey + 1 })),
}));

// Boot the first experiment before React mounts.
applyScenario(initialId, defaultParams(getExperiment(initialId)), null, 1);
rt.playing = true;
useStore.setState({ integrator: rt.integrator.name, structure: rt.structureVersion });
