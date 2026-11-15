import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { rt } from '../state/sim';
import { useStore } from '../state/store';
import { dotTexture, glowTexture } from './textures';
import { MAX_RING_LABELS, gridInfo, labelElements, ringLabelElements } from './labels';
import { createBodyMaterial, lightPosition } from './materials';
import { num } from '../ui/format';
import { TrailMesh, createTrailMaterial } from './trailMesh';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
interface LabelSlot { el: HTMLDivElement; x: number; y: number; prio: number }
const labelSlots: LabelSlot[] = [];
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
  const trailLines = useRef(new Map<number, TrailMesh>());
  const trailMaterial = useMemo(() => createTrailMaterial(), []);
  const ring = useRef<THREE.Mesh>(null);
  const arrow = useRef<THREE.Group>(null);
  const materials = useMemo(() => new Map(meta.map((m) => [m.id, createBodyMaterial(m.kind, m.color)])), [meta]);
  useEffect(() => () => { for (const m of materials.values()) m.dispose(); }, [materials]);
  const markers = useRef<THREE.Points>(null);
  const ghosts = useRef<THREE.Points>(null);
  const bary = useRef<THREE.Group>(null);
  const { camera, size, gl } = useThree();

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
    labelSlots.length = 0;
    let vmax = 0;
    for (let k = 0; k < 3 * n; k += 3) vmax = Math.max(vmax, Math.hypot(s.vel[k], s.vel[k + 1], s.vel[k + 2]));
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
      if (gl) { gl.position.set(x, y, z); gl.scale.setScalar(Math.max(r * 11, dist * 0.03)); }
      if (i < 64) mpos.setXYZ(i, x, y, z);
      if (!lightSet && m.kind === 'star') { lightPosition.value.set(x, y, z); lightSet = true; }

      // Labels (DOM)
      const el = labelElements.get(m.id);
      if (el) {
        const visible = show.labels && (n <= 14 || m.id === ui.selectedId || m.kind === 'star');
        if (!visible) { el.style.display = 'none'; }
        else {
          tmp.set(x, y, z).project(camera);
          if (tmp.z > 1 || Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) el.style.display = 'none';
          else {
            const px = (tmp.x * 0.5 + 0.5) * size.width;
            const py = (-tmp.y * 0.5 + 0.5) * size.height;
            // offset by the body's on-screen radius so the label never sits on the disc
            const persp = camera as THREE.PerspectiveCamera;
            const rpx = (r / (dist * Math.tan((persp.fov * Math.PI) / 360))) * (size.height / 2);
            const prio = (m.id === ui.selectedId ? 1e9 : 0) + (m.kind === 'star' ? 1e6 : 0) + s.mass[i];
            labelSlots.push({ el, x: px + Math.min(rpx, 60) + 4, y: py - 9, prio });
          }
        }
      }
    }
    if (!lightSet) lightPosition.value.set(-ox, -oy, -oz);

    // Place labels by priority (selected, stars, then mass) and hide any that would collide.
    labelSlots.sort((p, q) => q.prio - p.prio);
    for (let a = 0; a < labelSlots.length; a++) {
      const L = labelSlots[a];
      let clash = false;
      for (let b = 0; b < a && !clash; b++) {
        const K = labelSlots[b];
        clash = K.prio >= 0 && Math.abs(K.y - L.y) < 14 && L.x < K.x + 84 && K.x < L.x + 84;
      }
      if (clash) { L.el.style.display = 'none'; L.prio = -1; }
      else { L.el.style.display = 'block'; L.el.style.transform = `translate(${L.x.toFixed(1)}px, ${L.y.toFixed(1)}px)`; }
    }

    // Grid ring labels
    for (let k = 0; k < MAX_RING_LABELS; k++) {
      const el = ringLabelElements[k];
      if (!el) continue;
      const rr = gridInfo.radii[k];
      if (rr === undefined || !show.grid) { el.style.display = 'none'; continue; }
      tmp.set(rr * 0.9659, rr * 0.2588, 0).project(camera);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1 || Math.abs(tmp.y) > 1) { el.style.display = 'none'; continue; }
      const unit = rt.scenario.units.length;
      const text = `${num(rr, 3)}${unit ? ` ${unit}` : ''}`;
      if (el.textContent !== text) el.textContent = text;
      el.style.display = 'block';
      el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * size.width + 3).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * size.height - 13).toFixed(1)}px)`;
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
      // Velocity vector of the selected body (length relative to the fastest body)
      if (arrow.current) {
        const v = idx >= 0 ? tmp2.set(s.vel[3 * idx], s.vel[3 * idx + 1], s.vel[3 * idx + 2]) : null;
        if (frameIdx >= 0 && v) v.sub(tmp.set(s.vel[3 * frameIdx], s.vel[3 * frameIdx + 1], s.vel[3 * frameIdx + 2]));
        const speed = v ? v.length() : 0;
        arrow.current.visible = idx >= 0 && speed > 0 && vmax > 0;
        if (arrow.current.visible && v) {
          const p = ring.current.position;
          const dist = p.distanceTo(camera.position);
          const len = dist * (0.025 + 0.065 * Math.min(1, speed / vmax));
          const thick = dist * 0.0016;
          arrow.current.position.copy(p);
          arrow.current.quaternion.setFromUnitVectors(UP, v.multiplyScalar(1 / speed));
          const [shaft, head] = arrow.current.children;
          shaft.scale.set(thick, len, thick);
          shaft.position.set(0, len / 2, 0);
          head.scale.setScalar(dist * 0.0075);
          head.position.set(0, len, 0);
        }
      }
    }

    // Barycentre marker (the origin of the inertial frame)
    if (bary.current) {
      bary.current.position.set(-ox, -oy, -oz);
      bary.current.scale.setScalar(tmp.set(-ox, -oy, -oz).distanceTo(camera.position) * 0.012);
      bary.current.visible = show.grid;
    }

    // Trails (screen-space ribbons, constant width in CSS pixels)
    const group = trailGroup.current;
    if (group) {
      group.visible = show.trails;
      gl.getDrawingBufferSize(trailMaterial.uniforms.resolution.value);
      trailMaterial.uniforms.width.value = 1.7 * gl.getPixelRatio() + 1;
      const tr = rt.trails;
      const cap = tr.capacity;
      const seen = new Set<number>();
      for (let i = 0; i < n && show.trails; i++) {
        const m = rt.meta[i];
        seen.add(m.id);
        let trail = trailLines.current.get(m.id);
        if (!trail || trail.capacity !== cap + 1) {
          if (trail) { group.remove(trail.mesh); trail.dispose(); }
          trail = new TrailMesh(cap + 1, trailMaterial);
          group.add(trail.mesh);
          trailLines.current.set(m.id, trail);
        }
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
          const a = (k + 1) / (count + 1);
          const w = 0.02 + 0.78 * a * a * a;
          trail.set(k, d[o] - fx, d[o + 1] - fy, d[o + 2] - fz, col.r * w, col.g * w, col.b * w, a);
        }
        // join the trail to the body's current position
        trail.set(count, s.pos[3 * i] - ox, s.pos[3 * i + 1] - oy, s.pos[3 * i + 2] - oz, col.r * 0.9, col.g * 0.9, col.b * 0.9, 1);
        trail.commit(count + 1);
      }
      for (const [id, trail] of trailLines.current) {
        if (!seen.has(id) && show.trails) {
          group.remove(trail.mesh); trail.dispose();
          trailLines.current.delete(id);
        }
      }
    }
  });

  return (
    <>
      <CameraRig />
      <Backdrop />
      <ReferenceGrid />

      <group ref={trailGroup} />

      {meta.map((m) => (
        <group key={m.id}>
          <group ref={(g) => { if (g) bodyRefs.current.set(m.id, g); else bodyRefs.current.delete(m.id); }}>
            <mesh material={materials.get(m.id)}>
              <sphereGeometry args={[1, m.kind === 'body' ? 24 : 48, m.kind === 'body' ? 16 : 32]} />
            </mesh>
          </group>
          {m.kind === 'star' && (
            <sprite ref={(sp) => { if (sp) glowRefs.current.set(m.id, sp); else glowRefs.current.delete(m.id); }}>
              <spriteMaterial map={glowTexture()} color={m.color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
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

      <group ref={arrow} visible={false}>
        <mesh>
          <cylinderGeometry args={[1, 1, 1, 8]} />
          <meshBasicMaterial color="#e9e6df" transparent opacity={0.9} toneMapped={false} />
        </mesh>
        <mesh>
          <coneGeometry args={[0.55, 1.6, 14]} />
          <meshBasicMaterial color="#e9e6df" toneMapped={false} />
        </mesh>
      </group>

      <group ref={bary}>
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[new Float32Array([-1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1]), 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#939bab" transparent opacity={0.8} />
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

/**
 * Static star backdrop: a sparse all-sky field plus a denser, fainter band
 * along one great circle (as the Milky Way appears from inside the disc), and
 * a few brighter stars. Scaled with the scene so it always sits far behind it.
 */
function Backdrop() {
  const cameraKey = useStore((s) => s.cameraKey);
  const group = useRef<THREE.Group>(null);
  const { faint, bright } = useMemo(() => {
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
    // band pole, tilted well away from the simulation's z axis
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05, 0.35, 0.6));
    const v = new THREE.Vector3();
    const build = (count: number, bandShare: number, lo: number, hi: number) => {
      const pos = new Float32Array(count * 3), color = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const th = rnd() * Math.PI * 2;
        const inBand = rnd() < bandShare;
        const u = inBand ? Math.max(-1, Math.min(1, Math.sin(gauss() * 0.16))) : rnd() * 2 - 1;
        const r = Math.sqrt(1 - u * u);
        v.set(r * Math.cos(th), r * Math.sin(th), u);
        if (inBand) v.applyQuaternion(tilt);
        pos[3 * i] = v.x; pos[3 * i + 1] = v.y; pos[3 * i + 2] = v.z;
        const b = (lo + (hi - lo) * rnd() ** 3) * (inBand ? 0.6 : 1);
        const warm = rnd();
        color[3 * i] = b * (0.80 + 0.20 * warm); color[3 * i + 1] = b * 0.86; color[3 * i + 2] = b * (1 - 0.18 * warm);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      return g;
    };
    return { faint: build(5200, 0.55, 0.16, 0.85), bright: build(110, 0.2, 0.7, 1) };
  }, []);
  useEffect(() => { group.current?.scale.setScalar(rt.scenario.extent * 1500); }, [cameraKey]);
  return (
    <group ref={group}>
      <points geometry={faint} frustumCulled={false}>
        <pointsMaterial size={1.5} sizeAttenuation={false} vertexColors transparent opacity={0.9} depthWrite={false} toneMapped={false} />
      </points>
      <points geometry={bright} frustumCulled={false}>
        <pointsMaterial size={3.2} sizeAttenuation={false} vertexColors map={glowTexture()} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </points>
    </group>
  );
}

/** Largest "nice" number (1, 2 or 5 × 10^k) not exceeding x. */
function niceStep(x: number): number {
  const mag = 10 ** Math.floor(Math.log10(x));
  const f = x / mag;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * mag;
}

/**
 * Polar grid in the reference plane. Rings sit at round distances in the
 * experiment's own length unit and are labelled, so the grid is a scale bar.
 */
function ReferenceGrid() {
  const cameraKey = useStore((s) => s.cameraKey);
  const on = useStore((s) => s.show.grid);
  const geom = useMemo(() => {
    const extent = rt.scenario.extent;
    const step = niceStep(extent / 3);
    const radii: number[] = [];
    for (let r = step; r <= extent * 1.32 && radii.length < MAX_RING_LABELS; r += step) radii.push(Number(r.toPrecision(6)));
    gridInfo.radii = radii;
    const pts: number[] = [];
    const SEG = 160;
    for (const r of radii) {
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2, b = ((k + 1) / SEG) * Math.PI * 2;
        pts.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(b), r * Math.sin(b), 0);
      }
    }
    const r0 = radii[0] ?? 0, r1 = radii[radii.length - 1] ?? 0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      pts.push(r0 * Math.cos(a), r0 * Math.sin(a), 0, r1 * Math.cos(a), r1 * Math.sin(a), 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraKey]);
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <group visible={on}>
      <lineSegments geometry={geom} frustumCulled={false}>
        <lineBasicMaterial color="#6f819b" transparent opacity={0.2} depthWrite={false} />
      </lineSegments>
    </group>
  );
}
