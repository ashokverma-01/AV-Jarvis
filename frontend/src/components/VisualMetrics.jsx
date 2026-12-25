import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity } from 'lucide-react';
import { getActivity } from '../services/api.js';

const ROWS = (backendStatus, dbStatus) => [
  { label: 'Express API', value: backendStatus, color: 'var(--accent-cyan)' },
  { label: 'MongoDB', value: dbStatus, color: 'var(--accent-emerald)' },
  { label: 'Voice Engine', value: 'ElevenLabs + WebSpeech', color: '#a78bfa' },
  { label: 'AI Brain', value: 'Gemini Vision + Tools', color: '#38bdf8' },
];

const W = 480;
const H = 160;
const REFRESH_MS = 60000;

function hourLabel(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

export default function VisualMetrics({ backendStatus, dbStatus }) {
  const chartRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [hover, setHover] = useState(null); // index of the hovered hour

  useEffect(() => {
    let alive = true;
    const load = () =>
      getActivity()
        .then((res) => alive && (setData(res), setError(false)))
        .catch(() => alive && setError(true));
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const buckets = data?.buckets || [];
  const maxChats = Math.max(1, ...buckets.map((b) => b.chats));
  const maxActions = Math.max(1, ...buckets.map((b) => b.actions));
  const slot = W / Math.max(1, buckets.length);

  // Real hourly counts drawn as bars: cyan = chat messages from you, red = PC actions Taniya did
  const bars = useMemo(
    () =>
      buckets.map((b, i) => {
        const x = i * slot + slot * 0.18;
        const w = slot * 0.64;
        const chatH = (b.chats / maxChats) * (H - 24);
        const actH = (b.actions / maxActions) * (H - 24);
        return { x, w, chatH, actH };
      }),
    [buckets, slot, maxChats, maxActions]
  );

  const handleMove = (event) => {
    const box = chartRef.current?.getBoundingClientRect();
    if (!box || !buckets.length) return;
    const pos = (event.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(buckets.length - 1, Math.floor(pos * buckets.length))));
  };

  const hovered = hover !== null ? buckets[hover] : null;
  const totals = data?.totals;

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
          className="signal-chart is-real"
          aria-label="Taniya activity in the last 24 hours"
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
          onTouchMove={(event) => handleMove(event.touches[0])}
          onTouchEnd={() => setHover(null)}
        >
          <div className="signal-head">
            <span className="live-badge">REAL</span>
            <span className="signal-title">Last 24 hours</span>
            <span className="signal-readout">
              {totals ? `${totals.chatMessages} chats · ${totals.pcActions} PC kaam · ${totals.memoriesSaved} memory` : error ? 'data nahi mila' : 'loading...'}
            </span>
          </div>

          <svg className="signal-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {[40, 80, 120].map((y) => (
              <line key={y} x1="0" x2={W} y1={y} y2={y} className="signal-grid" />
            ))}
            {bars.map((b, i) => (
              <g key={i} opacity={hover === null || hover === i ? 1 : 0.45}>
                <rect x={b.x} y={H - b.chatH} width={b.w} height={b.chatH} fill="#00e5ff" />
                <rect x={b.x} y={H - b.actH} width={b.w / 3} height={b.actH} fill="#ff2d55" />
              </g>
            ))}
          </svg>

          {hovered && (
            <div className="signal-tip" style={{ left: `${((hover + 0.5) / buckets.length) * 100}%` }}>
              <strong>{hourLabel(hovered.start)}</strong>
              <span>chat: {hovered.chats}</span>
              <span>jawab: {hovered.replies}</span>
              <span>PC kaam: {hovered.actions}</span>
              <span>memory: {hovered.memories}</span>
            </div>
          )}

          <div className="signal-foot">
            <span>{buckets.length ? `${hourLabel(buckets[0].start)} – ${hourLabel(buckets[buckets.length - 1].start)}` : ''}</span>
            <span className="signal-legend">
              <i className="legend-chat" /> chat <i className="legend-act" /> PC kaam
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
