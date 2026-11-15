import * as THREE from 'three';

/**
 * Screen-space ribbon for orbital trails.
 *
 * WebGL draws GL lines exactly one device pixel wide, which on a high-DPI
 * display is a faint hairline. Each trail is therefore a triangle strip whose
 * vertices are pushed sideways in the vertex shader, perpendicular to the
 * path's on-screen direction, to a constant width in CSS pixels. A single
 * continuous strip has no overlapping joints, so additive blending stays even.
 *
 * The CPU writes each point once into one buffer; the `prev`, `position` and
 * `next` attributes are three views of that same buffer, offset by one point.
 */
const VERT = /* glsl */ `
  attribute vec3 prev;
  attribute vec3 next;
  attribute float side;
  attribute vec3 color;
  attribute float taper;
  uniform vec2 resolution;
  uniform float width;
  varying vec3 vColor;
  varying float vSide;
  void main() {
    mat4 m = projectionMatrix * modelViewMatrix;
    vec4 c = m * vec4(position, 1.0);
    vec4 p = m * vec4(prev, 1.0);
    vec4 n = m * vec4(next, 1.0);
    vec2 half_res = resolution * 0.5;
    vec2 cs = c.xy / c.w * half_res;
    vec2 d1 = p.w > 0.0 ? cs - p.xy / p.w * half_res : vec2(0.0);
    vec2 d2 = n.w > 0.0 ? n.xy / n.w * half_res - cs : vec2(0.0);
    float l1 = length(d1), l2 = length(d2);
    vec2 dir = (l1 > 1e-4 ? d1 / l1 : vec2(0.0)) + (l2 > 1e-4 ? d2 / l2 : vec2(0.0));
    float ld = length(dir);
    dir = ld > 1e-4 ? dir / ld : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);
    c.xy += normal * side * (width * 0.5 * mix(0.45, 1.0, taper)) / half_res * c.w;
    gl_Position = c;
    vColor = color;
    vSide = side;
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vSide;
  void main() {
    // soft edges: full brightness in the core, fading over the outer part
    float a = smoothstep(1.0, 0.35, abs(vSide));
    gl_FragColor = vec4(vColor * a, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createTrailMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { resolution: { value: new THREE.Vector2(1, 1) }, width: { value: 3 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export class TrailMesh {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** Points, padded by one at each end: slot j+1 holds point j; 2 vertices per point. */
  private readonly points: Float32Array;
  private readonly colors: Float32Array;
  private readonly attrs: THREE.BufferAttribute[];
  private readonly colorAttr: THREE.BufferAttribute;
  private readonly tapers: Float32Array;
  private readonly taperAttr: THREE.BufferAttribute;

  /** @param capacity maximum number of points in the trail */
  constructor(capacity: number, material: THREE.ShaderMaterial) {
    this.capacity = capacity;
    const verts = capacity * 2;
    this.points = new Float32Array((capacity + 2) * 6);
    const buf = this.points.buffer;
    const view = (pointOffset: number) => new THREE.BufferAttribute(new Float32Array(buf, pointOffset * 6 * 4, verts * 3), 3);
    const prev = view(0), pos = view(1), next = view(2);
    this.attrs = [prev, pos, next];
    this.colors = new Float32Array(verts * 3);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 3);
    this.tapers = new Float32Array(verts);
    this.taperAttr = new THREE.BufferAttribute(this.tapers, 1);
    const side = new Float32Array(verts);
    for (let k = 0; k < capacity; k++) { side[2 * k] = 1; side[2 * k + 1] = -1; }
    const index = new Uint32Array(Math.max(0, capacity - 1) * 6);
    for (let k = 0; k < capacity - 1; k++) {
      index.set([2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2], 6 * k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('prev', prev);
    g.setAttribute('position', pos);
    g.setAttribute('next', next);
    g.setAttribute('color', this.colorAttr);
    g.setAttribute('taper', this.taperAttr);
    g.setAttribute('side', new THREE.BufferAttribute(side, 1));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.setDrawRange(0, 0);
    for (const a of [...this.attrs, this.colorAttr, this.taperAttr]) a.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  /** Write point j (0-based) with its colour and width factor (0 = oldest, 1 = newest). */
  set(j: number, x: number, y: number, z: number, r: number, g: number, b: number, taper: number): void {
    this.tapers[2 * j] = taper; this.tapers[2 * j + 1] = taper;
    const p = this.points, o = (j + 1) * 6;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = x; p[o + 4] = y; p[o + 5] = z;
    const c = this.colors, q = j * 6;
    c[q] = r; c[q + 1] = g; c[q + 2] = b; c[q + 3] = r; c[q + 4] = g; c[q + 5] = b;
  }

  /** Finish a frame: `count` points were written with set(). */
  commit(count: number): void {
    const p = this.points;
    if (count > 0) {
      // pad: the point before the first is the first, the point after the last is the last
      for (let c = 0; c < 6; c++) { p[c] = p[6 + c]; p[(count + 1) * 6 + c] = p[count * 6 + c]; }
    }
    for (const a of this.attrs) a.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.taperAttr.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
