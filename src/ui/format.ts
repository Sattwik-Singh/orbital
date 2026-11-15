const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number) => String(n).replace('-', '⁻').replace(/\d/g, (d) => SUP[+d]);

/** Scientific notation with a real multiplication sign and superscript exponent: 3.16 × 10⁻³ */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  const m = v / 10 ** e;
  const ms = m.toFixed(digits);
  if (Math.abs(+ms) >= 10) return `${(m / 10).toFixed(digits)} × 10${sup(e + 1)}`;
  return `${ms} × 10${sup(e)}`;
}

/** Plain decimal where readable, scientific otherwise. */
export function num(v: number, sig = 4): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) return Number(v.toPrecision(sig)).toString();
  return sci(v, Math.max(0, sig - 2));
}

/** Signed fixed-width-ish number for tables of vectors. */
export function signed(v: number, sig = 4): string {
  const s = num(Math.abs(v), sig);
  return `${v < 0 ? '−' : '+'}${s}`;
}

/** Compact axis tick label. */
export function tick(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e4) return Number(v.toPrecision(3)).toString();
  const e = Math.floor(Math.log10(a) + 1e-9);
  const m = v / 10 ** e;
  const ms = Number(m.toPrecision(2));
  return ms === 1 ? `10${sup(e)}` : ms === -1 ? `−10${sup(e)}` : `${ms}×10${sup(e)}`;
}
