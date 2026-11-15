import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { rt } from '../state/sim';
import { useStore } from '../state/store';
import { dotTexture, glowTexture } from './textures';
import { labelElements } from './labels';

const tmp = new THREE.Vector3();
const col = new THREE.Color();

/**
 * Everything drawn in the 3D viewport, and the one place the simulation is
 * advanced. Positions are copied from the physics arrays straight into
 * Three.js objects each frame — React is not involved in per-frame updates.
 */
export function Scene() {
  const structure = useStore((s) => s.structure);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const meta = useMemo(() => rt.meta.map((m) => ({ ...m })), [structure]); // eslint-disable-line react-hooks/exhaustive-deps

  const bodyRefs = useRef(new Map<number, THREE.Group>());
  const pickRefs = useRef(new Map<number, THREE.Mesh>());
  const glowRefs = useRef(new Map<number, THREE.Sprite>());
  const trailGroup = useRef<THREE.Group>(null);
  const trailLines = useRef(new Map<number, THREE.Line>());
  const ring = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const markers = useRef<THREE.Points>(null);
  const ghosts = useRef<THREE.Points>(null);
  const bary = useRef<THREE.Group>(null);
  const { camera, size } = useThree();

  // Point clouds for always-visible markers and the shadow twin.
  const pointGeoms = useMemo(() => {
    const mk = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
      g.setDrawRange(0, 0);
      return g;
    };
    return { markers: mk(), ghosts: mk() };
  }, []);

  useEffect(() => {
    const colors = pointGeoms.markers.getAttribute('color') as THREE.BufferAttribute;
    const gcolors = pointGeoms.ghosts.getAttribute('color') as THREE.BufferAttribute;
    meta.forEach((m, i) => {
      if (i >= 64) return;
      col.set(m.color);
      colors.setXYZ(i, col.r, col.g, col.b);
      gcolors.setXYZ(i, col.r, col.g, col.b);
    });
    colors.needsUpdate = true;
    gcolors.needsUpdate = true;
  }, [meta, pointGeoms]);

  useFrame((_, delta) => {
    rt.advance(delta);
    const ui = useStore.getState();
    if (ui.structure !== rt.structureVersion) { ui.syncStructure(); return; }

    const s = rt.state;
    const n = s.n;
    const show = ui.show;
    const frameIdx = ui.frameId === null ? -1 : rt.meta.findIndex((m) => m.id === ui.frameId);
    const ox = frameIdx >= 0 ? s.pos[3 * frameIdx] : 0;
    const oy = frameIdx >= 0 ? s.pos[3 * frameIdx + 1] : 0;
    const oz = frameIdx >= 0 ? s.pos[3 * frameIdx + 2] : 0;
    const extent = rt.scenario.extent;

    // Bodies
    let lightSet = false;
    const mpos = pointGeoms.markers.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const m = rt.meta[i];
      const x = s.pos[3 * i] - ox, y = s.pos[3 * i + 1] - oy, z = s.pos[3 * i + 2] - oz;
      const g = bodyRefs.current.get(m.id);
      const r = show.trueScale ? Math.max(m.physRadius, extent * 1e-6) : m.radius;
      if (g) { g.position.set(x, y, z); g.scale.setScalar(r); }
      const dist = tmp.set(x, y, z).distanceTo(camera.position);
      const pick = pickRefs.current.get(m.id);
      if (pick) { pick.position.set(x, y, z); pick.scale.setScalar(Math.max(r * 1.4, dist * 0.014)); }
      const gl = glowRefs.current.get(m.id);
      if (gl) { gl.position.set(x, y, z); gl.scale.setScalar(Math.max(r * 7, dist * 0.02)); }
      if (i < 64) mpos.setXYZ(i, x, y, z);
      if (!lightSet && m.kind === 'star' && light.current) { light.current.position.set(x, y, z); lightSet = true; }

      // Labels (DOM)
      const el = labelElements.get(m.id);
      if (el) {
        const visible = show.labels && (n <= 14 || m.id === ui.selectedId || m.kind === 'star');
        if (!visible) { el.style.display = 'none'; }
        else {
          tmp.set(x, y, z).project(camera);
          if (tmp.z > 1 || Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) el.style.display = 'none';
          else {
            el.style.display = 'block';
            const px = (tmp.x * 0.5 + 0.5) * size.width;
            const py = (-tmp.y * 0.5 + 0.5) * size.height;
            // offset by the body's on-screen radius so the label never sits on the disc
            const persp = camera as THREE.PerspectiveCamera;
            const rpx = (r / (dist * Math.tan((persp.fov * Math.PI) / 360))) * (size.height / 2);
            el.style.transform = `translate(${(px + Math.min(rpx, 60) + 4).toFixed(1)}px, ${(py - 9).toFixed(1)}px)`;
          }
        }
      }
    }
    mpos.needsUpdate = true;
    pointGeoms.markers.setDrawRange(0, Math.min(n, 64));

    // Shadow twin
    if (ghosts.current) {
      const sh = rt.shadow;
      const on = !!sh && show.twin && sh.n === n;
      ghosts.current.visible = on;
      if (on && sh) {
        const gp = pointGeoms.ghosts.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < Math.min(n, 64); i++) gp.setXYZ(i, sh.pos[3 * i] - ox, sh.pos[3 * i + 1] - oy, sh.pos[3 * i + 2] - oz);
        gp.needsUpdate = true;
        pointGeoms.ghosts.setDrawRange(0, Math.min(n, 64));
      }
    }

    // Selection ring (billboard, constant apparent size)
    if (ring.current) {
      const idx = ui.selectedId === null ? -1 : rt.meta.findIndex((m) => m.id === ui.selectedId);
      ring.current.visible = idx >= 0;
      if (idx >= 0) {
        const m = rt.meta[idx];
        ring.current.position.set(s.pos[3 * idx] - ox, s.pos[3 * idx + 1] - oy, s.pos[3 * idx + 2] - oz);
        const dist = ring.current.position.distanceTo(camera.position);
        const r = show.trueScale ? m.physRadius : m.radius;
        ring.current.scale.setScalar(Math.max(r * 1.9, dist * 0.022));
        ring.current.quaternion.copy(camera.quaternion);
      }
    }

    // Barycentre marker (the origin of the inertial frame)
    if (bary.current) {
      bary.current.position.set(-ox, -oy, -oz);
      bary.current.scale.setScalar(tmp.set(-ox, -oy, -oz).distanceTo(camera.position) * 0.012);
      bary.current.visible = show.grid;
    }

    // Trails
    const group = trailGroup.current;
    if (group) {
      group.visible = show.trails;
      const tr = rt.trails;
      const cap = tr.capacity;
      const seen = new Set<number>();
      for (let i = 0; i < n && show.trails; i++) {
        const m = rt.meta[i];
        seen.add(m.id);
        let line = trailLines.current.get(m.id);
        if (!line || line.userData.cap !== cap) {
          if (line) { group.remove(line); line.geometry.dispose(); (line.material as THREE.Material).dispose(); }
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array((cap + 1) * 3), 3));
          geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array((cap + 1) * 3), 3));
          line = new THREE.Line(geom, new THREE.LineBasicMaterial({
            vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
          }));
          line.frustumCulled = false;
          line.userData.cap = cap;
          group.add(line);
          trailLines.current.set(m.id, line);
        }
        const pa = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        const ca = line.geometry.getAttribute('color') as THREE.BufferAttribute;
        const p = pa.array as Float32Array, c = ca.array as Float32Array;
        col.set(m.color);
        const count = tr.n === n ? tr.count : 0;
        const d = tr.data;
        for (let k = 0; k < count; k++) {
          const slot = tr.slot(k);
          const o = (i * cap + slot) * 3;
          let fx = 0, fy = 0, fz = 0;
          if (frameIdx >= 0) {
            const f = (frameIdx * cap + slot) * 3;
            fx = d[f]; fy = d[f + 1]; fz = d[f + 2];
          }
          p[3 * k] = d[o] - fx; p[3 * k + 1] = d[o + 1] - fy; p[3 * k + 2] = d[o + 2] - fz;
          const a = (k + 1) / (count + 1);
          const w = 0.04 + 0.86 * a * a;
          c[3 * k] = col.r * w; c[3 * k + 1] = col.g * w; c[3 * k + 2] = col.b * w;
        }
        // join the trail to the body's current position
        p[3 * count] = s.pos[3 * i] - ox; p[3 * count + 1] = s.pos[3 * i + 1] - oy; p[3 * count + 2] = s.pos[3 * i + 2] - oz;
        c[3 * count] = col.r * 0.9; c[3 * count + 1] = col.g * 0.9; c[3 * count + 2] = col.b * 0.9;
        pa.needsUpdate = true; ca.needsUpdate = true;
        line.geometry.setDrawRange(0, count + 1);
      }
      for (const [id, line] of trailLines.current) {
        if (!seen.has(id) && show.trails) {
          group.remove(line); line.geometry.dispose(); (line.material as THREE.Material).dispose();
          trailLines.current.delete(id);
        }
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <pointLight ref={light} intensity={2.6} decay={0} />
      <CameraRig />
      <Backdrop />
      <ReferenceGrid />

      <group ref={trailGroup} />

      {meta.map((m) => (
        <group key={m.id}>
          <group ref={(g) => { if (g) bodyRefs.current.set(m.id, g); else bodyRefs.current.delete(m.id); }}>
            <mesh>
              <sphereGeometry args={[1, m.kind === 'body' ? 20 : 40, m.kind === 'body' ? 14 : 28]} />
              {m.kind === 'star'
                ? <meshBasicMaterial color={m.color} toneMapped={false} />
                : <meshStandardMaterial color={m.color} roughness={0.9} metalness={0} emissive={m.color} emissiveIntensity={0.16} />}
            </mesh>
          </group>
          {m.kind === 'star' && (
            <sprite ref={(sp) => { if (sp) glowRefs.current.set(m.id, sp); else glowRefs.current.delete(m.id); }}>
              <spriteMaterial map={glowTexture()} color={m.color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </sprite>
          )}
          <mesh
            ref={(p) => { if (p) pickRefs.current.set(m.id, p); else pickRefs.current.delete(m.id); }}
            onClick={(e) => { e.stopPropagation(); select(m.id === selectedId ? null : m.id); }}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { document.body.style.cursor = ''; }}
          >
            <sphereGeometry args={[1, 10, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}

      <points ref={markers} geometry={pointGeoms.markers} frustumCulled={false}>
        <pointsMaterial size={3.5} sizeAttenuation={false} vertexColors map={dotTexture()} alphaTest={0.5} toneMapped={false} />
      </points>
      <points ref={ghosts} geometry={pointGeoms.ghosts} frustumCulled={false}>
        <pointsMaterial size={7} sizeAttenuation={false} vertexColors map={dotTexture()} transparent opacity={0.45} depthWrite={false} toneMapped={false} />
      </points>

      <mesh ref={ring} visible={false} renderOrder={5}>
        <ringGeometry args={[1, 1.07, 72]} />
        <meshBasicMaterial color="#e9e6df" transparent opacity={0.85} depthTest={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      <group ref={bary}>
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[new Float32Array([-1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1]), 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#939bab" transparent opacity={0.8} depthTest={false} />
        </lineSegments>
      </group>
    </>
  );
}

/** Frames the system when an experiment loads; otherwise leaves the camera to the user. */
function CameraRig() {
  const cameraKey = useStore((s) => s.cameraKey);
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; t: number } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    const extent = rt.scenario.extent;
    const elev = ((rt.scenario.elevation ?? 55) * Math.PI) / 180;
    const cam = camera as THREE.PerspectiveCamera;
    const dist = (extent * 1.18) / Math.tan((cam.fov * Math.PI) / 360);
    const az = -0.55;
    const pos = new THREE.Vector3(
      dist * Math.cos(elev) * Math.sin(az), -dist * Math.cos(elev) * Math.cos(az), dist * Math.sin(elev),
    );
    cam.near = extent * 0.002;
    cam.far = extent * 4000;
    cam.updateProjectionMatrix();
    if (controls.current) {
      controls.current.minDistance = extent * 0.03;
      controls.current.maxDistance = extent * 60;
    }
    if (first.current) {
      first.current = false;
      // one opening move: drift in from further out
      cam.position.copy(pos).multiplyScalar(1.5);
    }
    goal.current = { pos, t: 0 };
  }, [cameraKey, camera]);

  useFrame((_, delta) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    g.t += delta;
    const k = 1 - Math.exp(-delta * 4.2);
    camera.position.lerp(g.pos, k);
    c.target.lerp(tmp.set(0, 0, 0), k);
    c.update();
    if (g.t > 2.2 || camera.position.distanceTo(g.pos) < g.pos.length() * 1e-3) goal.current = null;
  });

  return (
    <OrbitControls
      ref={controls} makeDefault enableDamping dampingFactor={0.08} rotateSpeed={0.7} zoomSpeed={0.9}
      onStart={() => { goal.current = null; }}
    />
  );
}

/** Sparse static starfield, scaled with the scene so it always sits far behind it. */
function Backdrop() {
  const cameraKey = useStore((s) => s.cameraKey);
  const group = useRef<THREE.Group>(null);
  const geom = useMemo(() => {
    const N = 2600;
    const pos = new Float32Array(N * 3), color = new Float32Array(N * 3);
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos[3 * i] = r * Math.cos(th); pos[3 * i + 1] = r * Math.sin(th); pos[3 * i + 2] = u;
      const b = 0.25 + 0.75 * rnd() ** 3;
      const warm = rnd();
      color[3 * i] = b * (0.82 + 0.18 * warm); color[3 * i + 1] = b * 0.86; color[3 * i + 2] = b * (1 - 0.14 * warm);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    return g;
  }, []);
  useEffect(() => { group.current?.scale.setScalar(rt.scenario.extent * 1500); }, [cameraKey]);
  return (
    <group ref={group}>
      <points geometry={geom} frustumCulled={false}>
        <pointsMaterial size={1.6} sizeAttenuation={false} vertexColors transparent opacity={0.9} depthWrite={false} toneMapped={false} />
      </points>
    </group>
  );
}

/** Polar grid in the reference plane: rings at fractions of the framed extent, plus axes. */
function ReferenceGrid() {
  const cameraKey = useStore((s) => s.cameraKey);
  const on = useStore((s) => s.show.grid);
  const group = useRef<THREE.Group>(null);
  const geom = useMemo(() => {
    const pts: number[] = [];
    const SEG = 128;
    for (const r of [0.25, 0.5, 0.75, 1, 1.25]) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2, b = ((k + 1) / SEG) * Math.PI * 2;
        pts.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(b), r * Math.sin(b), 0);
      }
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      pts.push(0.25 * Math.cos(a), 0.25 * Math.sin(a), 0, 1.25 * Math.cos(a), 1.25 * Math.sin(a), 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return g;
  }, []);
  useEffect(() => { group.current?.scale.setScalar(rt.scenario.extent); }, [cameraKey]);
  return (
    <group ref={group} visible={on}>
      <lineSegments geometry={geom}>
        <lineBasicMaterial color="#5b6b82" transparent opacity={0.2} depthWrite={false} />
      </lineSegments>
    </group>
  );
}
