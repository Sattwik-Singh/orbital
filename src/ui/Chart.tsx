import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { tick } from './format';

export interface ChartSeries { label: string; color: string; width?: number; dash?: number[]; points?: boolean }

interface ChartProps {
  data: uPlot.AlignedData;
  series: ChartSeries[];
  xLog?: boolean;
  yLog?: boolean;
  xLabel?: string;
  /** x positions of vertical event markers. */
  markers?: number[];
  className?: string;
}

const AXIS = '#626b7b', GRID = 'rgba(42, 53, 69, 0.55)', MARK = '#ef8a6b';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const pow10 = (e: number) => (e === 0 ? '1' : e === 1 ? '10' : `10${String(e).replace('-', '⁻').replace(/\d/g, (d) => SUP[+d])}`);
const isPow10 = (v: number) => { const l = Math.log10(Math.abs(v)); return Math.abs(l - Math.round(l)) < 1e-6; };

const decadesOnly = (_: uPlot, splits: number[]) => splits.map((v) => (isPow10(v) ? v : null));

function logValues(_: uPlot, splits: number[]): string[] {
  const decades = splits.filter(isPow10);
  const stride = Math.max(1, Math.ceil(decades.length / 6));
  return splits.map((v) => {
    if (!isPow10(v)) return '';
    const e = Math.round(Math.log10(v));
    return e % stride === 0 ? pow10(e) : '';
  });
}

/** Thin wrapper around uPlot (canvas): fast enough for streaming data and log axes. */
export function Chart({ data, series, xLog, yLog, xLabel, markers, className }: ChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const markersRef = useRef<number[]>([]);
  markersRef.current = markers ?? [];
  const dataRef = useRef(data);
  dataRef.current = data;
  const signature = JSON.stringify([series, xLog, yLog, xLabel]);

  useEffect(() => {
    const el = host.current!;
    const font = '11px "Archivo Variable", system-ui, sans-serif';
    const axis = (log: boolean | undefined, size: number, label?: string): uPlot.Axis => ({
      stroke: AXIS, font, size, gap: 4,
      label, labelFont: font, labelSize: label ? 16 : 0, labelGap: 0,
      grid: { stroke: GRID, width: 1, ...(log ? { filter: decadesOnly } : {}) },
      ticks: { stroke: GRID, width: 1, size: 4, ...(log ? { filter: decadesOnly } : {}) },
      values: log ? logValues : (_, splits) => splits.map(tick),
    });
    const opts: uPlot.Options = {
      width: Math.max(80, el.clientWidth), height: Math.max(60, el.clientHeight),
      padding: [8, 18, 0, 0],
      legend: { show: false },
      cursor: { points: { show: false }, drag: { x: false, y: false } },
      scales: { x: { time: false, distr: xLog ? 3 : 1 }, y: { distr: yLog ? 3 : 1 } },
      axes: [axis(xLog, xLabel ? 40 : 26, xLabel), axis(yLog, 52)],
      series: [
        {},
        ...series.map((s) => ({
          label: s.label, stroke: s.color, width: s.width ?? 1.6, dash: s.dash,
          points: { show: !!s.points, size: 7, stroke: s.color, fill: '#0a0e14', width: 1.6 },
          spanGaps: false,
        })),
      ],
      hooks: {
        draw: [(u) => {
          const xs = markersRef.current;
          if (!xs.length) return;
          const { ctx } = u;
          ctx.save();
          ctx.strokeStyle = MARK; ctx.globalAlpha = 0.55; ctx.lineWidth = devicePixelRatio; ctx.setLineDash([3 * devicePixelRatio, 3 * devicePixelRatio]);
          const min = u.scales.x.min ?? -Infinity, max = u.scales.x.max ?? Infinity;
          for (const x of xs) {
            if (x < min || x > max) continue;
            const px = Math.round(u.valToPos(x, 'x', true));
            ctx.beginPath(); ctx.moveTo(px, u.bbox.top); ctx.lineTo(px, u.bbox.top + u.bbox.height); ctx.stroke();
          }
          ctx.restore();
        }],
      },
    };
    const u = new uPlot(opts, dataRef.current, el);
    plot.current = u;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) u.setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    ro.observe(el);
    return () => { ro.disconnect(); u.destroy(); plot.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => { plot.current?.setData(data); }, [data]);

  return <div ref={host} className={className} />;
}
