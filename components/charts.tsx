"use client";
import { useId, useState } from "react";

/** Small area sparkline for stat cards. */
export function Sparkline({ data, color = "#8b5cf6", className = "h-12 w-32" }: { data: number[]; color?: string; className?: string }) {
  const id = useId();
  const w = 120, h = 44;
  const max = Math.max(1, ...data), min = Math.min(0, ...data);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 10)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Line chart with dashed grid, y-axis labels and a hover tooltip. */
export function LineChart({ labels, data, seriesLabel, color = "#a78bfa" }: { labels: string[]; data: number[]; seriesLabel: string; color?: string }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 240, L = 32, R = 8, T = 12, B = 26;
  const rawMax = Math.max(1, ...data);
  const step = Math.max(1, Math.ceil(rawMax / 4));
  const max = step * 4;
  const x = (i: number) => L + (i / Math.max(1, data.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-60 w-full"
        role="img"
        aria-label={`${seriesLabel} chart`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - L) / (W - L - R)) * (data.length - 1));
          setHover(Math.min(data.length - 1, Math.max(0, i)));
        }}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(k * step)} y2={y(k * step)} stroke="var(--border)" strokeDasharray="3 4" />
            <text x={L - 8} y={y(k * step) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{k * step}</text>
          </g>
        ))}
        <path d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
        {labels.map((l, i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill={hover === i ? color : "var(--muted)"} fontWeight={hover === i ? 600 : 400}>
            {l}
          </text>
        ))}
        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke={color} strokeOpacity="0.35" />
            <circle cx={x(hover)} cy={y(data[hover])} r="5" fill="var(--surface)" stroke={color} strokeWidth="2.5" />
          </>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg border px-2.5 py-1 text-xs shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover]) / H) * 100}%`, marginTop: -10, background: "var(--surface-2)", borderColor: "var(--border)" }}
        >
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: color }} />
          <span className="muted">{seriesLabel}:</span> <b>{data[hover]}</b> <span className="muted">· {labels[hover]}</span>
        </div>
      )}
    </div>
  );
}
