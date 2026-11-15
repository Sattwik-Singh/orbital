import { useEffect } from 'react';
import { Viewport } from './render/Viewport';
import { getExperiment } from './simulation/presets';
import { useStore } from './state/store';
import { ChartsStrip } from './ui/ChartsStrip';
import { Lab } from './ui/Lab';
import { LeftPanel } from './ui/LeftPanel';
import { RightPanel } from './ui/RightPanel';
import { Clock, Transport } from './ui/Transport';
import { IconButton } from './ui/controls';
import { BottomPanelIcon, FocusIcon, LeftPanelIcon, LogoMark, RightPanelIcon } from './ui/icons';

const REPO_URL = 'https://github.com/'; // replaced with the project repository on deployment

export default function App() {
  const panels = useStore((s) => s.panels);
  const labOpen = useStore((s) => s.labOpen);
  const experimentId = useStore((s) => s.experimentId);
  const { togglePanel, setFocusMode, setLabOpen } = useStore.getState();
  const def = getExperiment(experimentId);
  const focus = !panels.left && !panels.right && !panels.bottom;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
      const s = useStore.getState();
      if (s.labOpen) return;
      if (e.code === 'Space') { e.preventDefault(); s.togglePlay(); }
      else if (e.key === '.') s.stepOnce();
      else if (e.key === 'r' || e.key === 'R') s.reset();
      else if (e.key === 'f' || e.key === 'F') s.setFocusMode(s.panels.left || s.panels.right || s.panels.bottom);
      else if (e.key === 'l' || e.key === 'L') s.setLabOpen(true);
    };
    // Shareable links: #solar-system etc. select an experiment.
    const onHash = () => {
      const id = location.hash.replace('#', '');
      const s = useStore.getState();
      if (id && id !== s.experimentId && getExperiment(id).id === id) s.loadExperiment(id);
    };
    // On small windows the side panels overlay the scene, so start them closed.
    let wasNarrow = window.innerWidth < 1100;
    const onResize = () => {
      const narrow = window.innerWidth < 1100;
      if (narrow && !wasNarrow) useStore.setState((s) => ({ panels: { ...s.panels, left: false, right: false } }));
      wasNarrow = narrow;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="flex h-full flex-col bg-void">
      <header className="z-20 flex h-12 shrink-0 items-center gap-4 border-b border-line bg-ink px-4">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="wide text-[15px] font-bold tracking-[0.14em] text-bone">ORBITAL</span>
        </div>
        <span className="hidden text-[12.5px] text-slate lg:inline">Gravitational mechanics laboratory</span>
        <div className="mx-1 hidden h-4 w-px bg-line md:block" />
        <h1 className="hidden min-w-0 truncate text-[13px] text-bone md:block">{def.title}</h1>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setLabOpen(true)} title="Open the integrator lab (L)"
            className="mr-2 flex h-8 items-center gap-2 whitespace-nowrap rounded-md border border-brass/50 px-3 text-[12.5px] font-medium text-brass hover:bg-brass/10"
          >
            <span className="flex gap-[3px]"><i className="h-2 w-[3px] rounded-sm bg-brass" /><i className="h-2 w-[3px] rounded-sm bg-sky" /></span>
            Integrator lab
          </button>
          <IconButton onClick={() => togglePanel('left')} label="Experiment panel" active={panels.left}><LeftPanelIcon /></IconButton>
          <IconButton onClick={() => togglePanel('bottom')} label="Diagnostics" active={panels.bottom}><BottomPanelIcon /></IconButton>
          <IconButton onClick={() => togglePanel('right')} label="Inspector panel" active={panels.right}><RightPanelIcon /></IconButton>
          <IconButton onClick={() => setFocusMode(!focus)} label="Focus on the simulation (F)" active={focus}><FocusIcon /></IconButton>
          {REPO_URL !== 'https://github.com/' && (
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="ml-2 text-[12.5px] text-slate hover:text-bone">Source</a>
          )}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {panels.left && (
          <aside className="absolute inset-y-0 left-0 z-10 w-[288px] shrink-0 border-r border-line bg-ink lg:static" aria-label="Experiment">
            <LeftPanel />
          </aside>
        )}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <Viewport />
            <div className="pointer-events-none absolute left-5 top-4"><Clock /></div>
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center"><Transport /></div>
          </div>
          {panels.bottom && (
            <div className="h-[232px] shrink-0 border-t border-line bg-ink"><ChartsStrip /></div>
          )}
        </main>
        {panels.right && (
          <aside className="absolute inset-y-0 right-0 z-10 w-[304px] shrink-0 border-l border-line bg-ink lg:static" aria-label="Inspector">
            <RightPanel />
          </aside>
        )}
      </div>

      {labOpen && <Lab />}
    </div>
  );
}
