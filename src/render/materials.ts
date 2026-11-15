import * as THREE from 'three';
import type { BodyKind } from '../simulation/types';

/** World-space position of the primary light (the first star), shared by all planet materials. */
export const lightPosition = { value: new THREE.Vector3() };

const VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Stars: self-luminous disc with limb darkening (brighter, whiter centre; deeper colour at the edge). */
const STAR_FRAG = /* glsl */ `
  uniform vec3 color;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    float mu = clamp(dot(normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0, 1.0);
    float limb = 0.42 + 0.58 * pow(mu, 0.55);
    vec3 core = mix(color, vec3(1.0), 0.55 * pow(mu, 2.0));
    gl_FragColor = vec4(core * limb, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Planets: lit by the star, with a soft terminator, a faint night side and a thin rim on the lit limb. */
const PLANET_FRAG = /* glsl */ `
  uniform vec3 color;
  uniform vec3 lightPos;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 L = normalize(lightPos - vWorld);
    float ndl = dot(N, L);
    float day = smoothstep(-0.12, 0.55, ndl);
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    vec3 c = color * (0.085 + 0.95 * day) + color * rim * (0.10 + 0.45 * day);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createBodyMaterial(kind: BodyKind, color: string): THREE.ShaderMaterial {
  const star = kind === 'star';
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: star ? STAR_FRAG : PLANET_FRAG,
    uniforms: star ? { color: { value: new THREE.Color(color) } } : { color: { value: new THREE.Color(color) }, lightPos: lightPosition },
    toneMapped: false,
  });
}
