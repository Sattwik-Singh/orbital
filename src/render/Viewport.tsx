import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './Scene';
import { MAX_RING_LABELS, labelElements, ringLabelElements } from './labels';
import { rt } from '../state/sim';
import { useStore } from '../state/store';

export function Viewport() {
  const structure = useStore((s) => s.structure);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const meta = useMemo(() => rt.meta.map((m) => ({ id: m.id, name: m.name })), [structure]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0">
      <Canvas
        camera={{ fov: 38, up: [0, 0, 1], position: [0, -8, 6], near: 0.01, far: 5000 }}
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => select(null)}
      >
        <color attach="background" args={['#05070b']} />
        <Scene />
      </Canvas>
      {/* soft vignette: draws the eye to the system and seats the overlaid panels */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 85% 85% at 50% 48%, transparent 55%, rgba(2,3,6,0.55) 100%)' }} />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: MAX_RING_LABELS }, (_, k) => (
          <div key={`ring${k}`} ref={(el) => { ringLabelElements[k] = el; }} className="ring-label num narrow" style={{ display: 'none' }} />
        ))}
        {meta.map((m) => (
          <div
            key={m.id}
            ref={(el) => { if (el) labelElements.set(m.id, el); else labelElements.delete(m.id); }}
            className="label-chip narrow" data-selected={m.id === selectedId} style={{ display: 'none' }}
            onClick={() => select(m.id)}
          >
            {m.name}
          </div>
        ))}
      </div>
    </div>
  );
}
