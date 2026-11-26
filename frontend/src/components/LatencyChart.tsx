'use client';

import React, { useState } from 'react';

interface SeriesPoint {
  label: string;
  avgLatencyMs: number;
  uptimePercent: number;
  checks: number;
}

export function LatencyChart({ series }: { series: SeriesPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-border text-xs text-slate-400">
        No probe telemetry collected yet. Trigger a synthetic probe to populate metrics.
      </div>
    );
  }

  const maxLat = Math.max(100, ...series.map((s) => s.avgLatencyMs));
  const width = 640;
  const height = 180;
  const padX = 18;
  const padY = 18;

  const points = series.map((pt, i) => {
    const x = series.length === 1 ? width / 2 : padX + (i / (series.length - 1)) * (width - padX * 2);
    const y = height - padY - (pt.avgLatencyMs / maxLat) * (height - padY * 2);
    return { x, y, ...pt };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - padY} L ${points[0].x.toFixed(1)} ${height - padY} Z`;

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="font-mono text-slate-300">
            Window: <strong className="text-white">{hovered.label} UTC</strong>
          </span>
          <span className="font-mono text-sky-300">
            Avg Latency: <strong>{hovered.avgLatencyMs} ms</strong>
          </span>
          <span className="font-mono text-emerald-300">
            Success: <strong>{hovered.uptimePercent}%</strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-400">{hovered.checks} probes</span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full overflow-visible">
        <defs>
          <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#1E2D4A" strokeWidth="1" />
        <line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke="#1E2D4A" strokeDasharray="4 4" strokeWidth="1" />
        <path d={areaPath} fill="url(#latencyFill)" />
        <path d={linePath} fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {points.map((p, idx) => (
          <g key={idx}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoveredIdx === idx ? 5.5 : 3.5}
              fill={p.uptimePercent < 100 ? '#F59E0B' : '#38BDF8'}
              stroke="#060B16"
              strokeWidth="2"
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={16}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
