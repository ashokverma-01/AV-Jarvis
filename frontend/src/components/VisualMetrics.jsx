import React, { useRef, useState } from 'react';
import { Activity } from 'lucide-react';

// One repeating wave, drawn twice so the chart can scroll without a visible jump
const POINTS = Array.from({ length: 49 }, (_, i) => {
  const y = 80 + Math.sin(i * 0.55) * 34 + Math.sin(i * 1.7) * 14 + (i % 7 === 0 ? -18 : 0);
  return [(i * 10).toFixed(1), Math.max(14, Math.min(146, y)).toFixed(1)];
});
const LINE = POINTS.map(([x, y]) => `${x},${y}`).join(' ');
const LINE_2 = POINTS.map(([x, y]) => `${(Number(x) + 480).toFixed(1)},${y}`).join(' ');
const AREA = `0,160 ${LINE} 480,160`;
const AREA_2 = `480,160 ${LINE_2} 960,160`;
const GRID_Y = [30, 65, 100, 135];

const ROWS = (backendStatus, dbStatus) => [
  { label: 'Express API', value: backendStatus, color: 'var(--accent-cyan)' },
  { label: 'MongoDB', value: dbStatus, color: 'var(--accent-emerald)' },
  { label: 'Voice Engine', value: 'ElevenLabs + WebSpeech', color: '#a78bfa' },
  { label: 'AI Brain', value: 'Gemini Vision + Tools', color: '#38bdf8' },
];

export default function VisualMetrics({ backendStatus, dbStatus }) {
  const chartRef = useRef(null);
  const [pointer, setPointer] = useState(null); // { x, y } in percent of the chart box

  const handleMove = (event) => {
    const box = chartRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    setPointer({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    });
  };

  // Readout: 0 at the bottom of the chart, 100 at the top
  const level = pointer ? Math.round(100 - pointer.y) : null;

  return (
    <section className="hud-panel metrics-panel">
      <div className="panel-header">
        <span>Visual Core &amp; Diagnostics</span>
        <Activity size={14} />
      </div>

      <div className="metrics-body">
        <div className="metric-cards">
          {ROWS(backendStatus, dbStatus).map((row) => (
            <div className="metric-row" key={row.label}>
              <span className="metric-label">{row.label}</span>
              <span className="metric-value" style={{ color: row.color }}>{row.value}</span>
            </div>
          ))}
        </div>

        <div
          ref={chartRef}
          className={`signal-chart ${pointer ? 'is-hover' : ''}`}
          aria-label="Live activity signal"
          onMouseMove={handleMove}
          onMouseLeave={() => setPointer(null)}
          onTouchMove={(event) => handleMove(event.touches[0])}
          onTouchEnd={() => setPointer(null)}
        >
          <div className="signal-head">
            <span className="live-badge">LIVE</span>
            <span className="signal-title">Activity signal</span>
            {pointer && <span className="signal-readout">{level}%</span>}
          </div>
          <svg className="signal-svg" viewBox="0 0 480 160" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="signalFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#00e5ff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {GRID_Y.map((y) => (
              <line key={y} x1="0" x2="480" y1={y} y2={y} className="signal-grid" />
            ))}
            <g className="signal-scroll">
              <polygon points={AREA} fill="url(#signalFill)" />
              <polygon points={AREA_2} fill="url(#signalFill)" />
              <polyline points={LINE} className="signal-line" />
              <polyline points={LINE_2} className="signal-line" />
            </g>
          </svg>
          {pointer && (
            <>
              <div className="signal-cross-x" style={{ left: `${pointer.x}%` }} />
              <div className="signal-cross-y" style={{ top: `${pointer.y}%` }} />
              <div className="signal-cross-dot" style={{ left: `${pointer.x}%`, top: `${pointer.y}%` }} />
            </>
          )}
          <div className="signal-foot">
            <span>{pointer ? 'cursor' : 'now'}</span>
            <span className="signal-now-dot" />
          </div>
        </div>
      </div>
    </section>
  );
}
