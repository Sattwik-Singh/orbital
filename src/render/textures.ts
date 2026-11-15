import * as THREE from 'three';

let glow: THREE.Texture | null = null;

/** Soft radial falloff used for star glows (generated once, on a canvas). */
export function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // tight bright corona, then a long faint halo
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.10, 'rgba(255,255,255,0.80)');
  grad.addColorStop(0.16, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.30, 'rgba(255,255,255,0.11)');
  grad.addColorStop(0.60, 'rgba(255,255,255,0.025)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  glow = new THREE.CanvasTexture(c);
  return glow;
}

let dot: THREE.Texture | null = null;
/** Small crisp disc for always-visible body markers. */
export function dotTexture(): THREE.Texture {
  if (dot) return dot;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  g.fill();
  dot = new THREE.CanvasTexture(c);
  return dot;
}
