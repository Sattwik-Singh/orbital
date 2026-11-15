/** Minimal dependency-free SVG line plotter for the validation figures. */
export interface Series { label: string; color: string; x: ArrayLike<number>; y: ArrayLike<number>; points?: boolean; dash?: string; width?: number }
export interface PlotSpec {
  title: string; subtitle?: string; xLabel: string; yLabel: string;
  xLog?: boolean; yLog?: boolean; series: Series[]; width?: number; height?: number;
  annotations?: { x: number; y: number; text: string; color: string }[];
}

const BG = '#0b0e13', FG = '#e9e6df', MUTED = '#8b93a1', GRID = '#1e242e';
const sup = (n: number) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);

function ticks(lo: number, hi: number, log: boolean): { v: number; label: string }[] {
  if (log) {
    const out = [];
    const a = Math.ceil(lo - 1e-9), b = Math.floor(hi + 1e-9);
    const stride = Math.max(1, Math.ceil((b - a + 1) / 7));
    for (let e = a; e <= b; e += stride) out.push({ v: e, label: `10${sup(e)}` });
    return out;
  }
  const span = hi - lo;
  const raw = span / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    out.push({ v, label: Math.abs(v) < 1e-12 ? '0' : Number(v.toPrecision(6)).toString() });
  }
  return out;
}

export function plot(spec: PlotSpec): string {
  const W = spec.width ?? 760, H = spec.height ?? 440;
  const m = { l: 74, r: 24, t: 62, b: 56 };
  const tx = (v: number) => (spec.xLog ? Math.log10(v) : v);
  const ty = (v: number) => (spec.yLog ? Math.log10(v) : v);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of spec.series) for (let i = 0; i < s.x.length; i++) {
    const X = tx(s.x[i]), Y = ty(s.y[i]);
    if (!Number.isFinite(X) || !Number.isFinite(Y)) continue;
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  const px = (x1 - x0) * 0.04 || 1, py = (y1 - y0) * 0.07 || 1;
  x0 -= px; x1 += px; y0 -= py; y1 += py;
  const sx = (v: number) => m.l + ((tx(v) - x0) / (x1 - x0)) * (W - m.l - m.r);
  const sy = (v: number) => H - m.b - ((ty(v) - y0) / (y1 - y0)) * (H - m.t - m.b);
  const sxT = (v: number) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r);
  const syT = (v: number) => H - m.b - ((v - y0) / (y1 - y0)) * (H - m.t - m.b);
  const font = `font-family="ui-sans-serif,-apple-system,Segoe UI,Helvetica,Arial,sans-serif"`;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  o += `<rect width="${W}" height="${H}" rx="10" fill="${BG}"/>`;
  o += `<text x="${m.l}" y="28" ${font} font-size="16" font-weight="600" fill="${FG}">${spec.title}</text>`;
  if (spec.subtitle) o += `<text x="${m.l}" y="47" ${font} font-size="12" fill="${MUTED}">${spec.subtitle}</text>`;
  for (const t of ticks(x0, x1, !!spec.xLog)) {
    const X = sxT(t.v);
    o += `<line x1="${X}" x2="${X}" y1="${m.t}" y2="${H - m.b}" stroke="${GRID}"/>`;
    o += `<text x="${X}" y="${H - m.b + 18}" ${font} font-size="11" fill="${MUTED}" text-anchor="middle">${t.label}</text>`;
  }
  for (const t of ticks(y0, y1, !!spec.yLog)) {
    const Y = syT(t.v);
    o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y}" y2="${Y}" stroke="${GRID}"/>`;
    o += `<text x="${m.l - 8}" y="${Y + 4}" ${font} font-size="11" fill="${MUTED}" text-anchor="end">${t.label}</text>`;
  }
  o += `<text x="${(m.l + W - m.r) / 2}" y="${H - 14}" ${font} font-size="12" fill="${MUTED}" text-anchor="middle">${spec.xLabel}</text>`;
  o += `<text transform="translate(18 ${(m.t + H - m.b) / 2}) rotate(-90)" ${font} font-size="12" fill="${MUTED}" text-anchor="middle">${spec.yLabel}</text>`;
  for (const s of spec.series) {
    let d = '';
    let pen = false;
    for (let i = 0; i < s.x.length; i++) {
      const X = sx(s.x[i]), Y = sy(s.y[i]);
      if (!Number.isFinite(X) || !Number.isFinite(Y)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${X.toFixed(1)} ${Y.toFixed(1)}`;
      pen = true;
    }
    o += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width ?? 2}" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
    if (s.points) for (let i = 0; i < s.x.length; i++) {
      o += `<circle cx="${sx(s.x[i]).toFixed(1)}" cy="${sy(s.y[i]).toFixed(1)}" r="4" fill="${BG}" stroke="${s.color}" stroke-width="2"/>`;
    }
  }
  for (const a of spec.annotations ?? []) {
    o += `<text x="${sx(a.x) + 8}" y="${sy(a.y) - 8}" ${font} font-size="12" font-weight="600" fill="${a.color}">${a.text}</text>`;
  }
  // legend
  let lx = W - m.r, ly = 28;
  for (const s of [...spec.series].reverse()) {
    const w = s.label.length * 6.6 + 30;
    lx -= w;
    o += `<line x1="${lx}" x2="${lx + 18}" y1="${ly - 4}" y2="${ly - 4}" stroke="${s.color}" stroke-width="2.5"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
    o += `<text x="${lx + 24}" y="${ly}" ${font} font-size="12" fill="${FG}">${s.label}</text>`;
  }
  return o + '</svg>\n';
}
