import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity } from 'lucide-react';
import { getActivity } from '../services/api.js';
import '../styles/diagnostics.css';

const REFRESH_MS = 60000;
const W = 480;
const H = 130;
const PAD = 10;

function hourLabel(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

// Smooth curve through points, horizontal control handles (no overshoot).
function smoothPath(points) {
  if (!points.length) return '';
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

function areaPath(points) {
  if (!points.length) return '';
  return `${smoothPath(points)} L${points[points.length - 1][0]},${H} L${points[0][0]},${H} Z`;
}

export default function VisualMetrics({ backendStatus, dbStatus }) {
  const chartRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [hover, setHover] = useState(null);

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
  const totals = data?.totals;
  const n = buckets.length;

  const day = useMemo(
    () => buckets.reduce((sum, b) => ({ chats: sum.chats + b.chats, actions: sum.actions + b.actions }), { chats: 0, actions: 0 }),
    [buckets]
  );

  const maxChats = Math.max(1, ...buckets.map((b) => b.chats));
  const maxActions = Math.max(1, ...buckets.map((b) => b.actions));
  const maxTotal = Math.max(1, ...buckets.map((b) => b.chats + b.actions));

  const xAt = (i) => PAD + (i * (W - PAD * 2)) / Math.max(1, n - 1);
  const yAt = (v, max) => H - PAD - (v / max) * (H - PAD * 2);
  const chatPts = buckets.map((b, i) => [xAt(i), yAt(b.chats, maxChats)]);
  const actPts = buckets.map((b, i) => [xAt(i), yAt(b.actions, maxActions)]);

  const handleMove = (event) => {
    const box = chartRef.current?.getBoundingClientRect();
    if (!box || !n) return;
    const pos = (event.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(n - 1, Math.round(pos * (n - 1)))));
  };

  const hovered = hover !== null ? buckets[hover] : null;
  const hoverPct = hover !== null && n > 1 ? (xAt(hover) / W) * 100 : 0;

  const tiles = [
    { label: 'Chat messages', value: totals?.chatMessages, hint: `${day.chats} aaj`, color: 'var(--neon-cyan)' },
    { label: 'PC kaam', value: totals?.pcActions, hint: `${day.actions} aaj`, color: 'var(--danger-red)' },
    { label: 'Conversations', value: totals?.conversations, hint: 'alag sessions', color: '#a78bfa' },
    { label: 'Memory saved', value: totals?.memoriesSaved, hint: 'Taniya ne yaad rakha', color: 'var(--danger-amber)' },
  ];

  const hexes = [
    { label: 'API', value: backendStatus, ok: backendStatus === 'online' },
    { label: 'DB', value: dbStatus, ok: dbStatus === 'connected' },
    { label: 'VOICE', value: 'Eleven', ok: true },
    { label: 'AI', value: 'Gemini', ok: true },
  ];

  return (
    <section className="hud-panel metrics-panel nx-panel">
      <div className="panel-header">
        <span>Visual Core &amp; Diagnostics</span>
        <Activity size={14} />
      </div>

      <div className="nx-body">
        <div className="nx-tiles">
          {tiles.map((t) => (
            <div className="nx-tile" key={t.label} style={{ '--tile': t.color }}>
              <span className="nx-tile-label">{t.label}</span>
              <span className="nx-tile-value">{error && t.value === undefined ? '--' : t.value ?? '…'}</span>
              <span className="nx-tile-hint">{t.hint}</span>
            </div>
          ))}
        </div>

        <div
          ref={chartRef}
          className="nx-chart"
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
          onTouchMove={(event) => handleMove(event.touches[0])}
          onTouchEnd={() => setHover(null)}
        >
          <div className="nx-chart-head">
            <span>Last 24 hours</span>
            <span className="nx-legend">
              <i className="nx-lg-chat" />CHAT
              <i className="nx-lg-act" />PC KAAM
            </span>
          </div>

          <div className="nx-plot">
            <svg className="nx-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="nx-fill-chat" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00e5ff" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#00e5ff" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="nx-fill-act" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff2d55" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#ff2d55" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((f) => (
                <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="nx-grid" />
              ))}
              {n > 1 && (
                <>
                  <path d={areaPath(chatPts)} fill="url(#nx-fill-chat)" />
                  <path d={areaPath(actPts)} fill="url(#nx-fill-act)" />
                  <path d={smoothPath(chatPts)} className="nx-line nx-line-chat" />
                  <path d={smoothPath(actPts)} className="nx-line nx-line-act" />
                </>
              )}
              {hovered && <line x1={xAt(hover)} x2={xAt(hover)} y1="0" y2={H} className="nx-cross" />}
            </svg>

            {hovered && (
              <>
                <span className="nx-dot nx-dot-chat" style={{ left: `${(xAt(hover) / W) * 100}%`, top: `${(yAt(hovered.chats, maxChats) / H) * 100}%` }} />
                <span className="nx-dot nx-dot-act" style={{ left: `${(xAt(hover) / W) * 100}%`, top: `${(yAt(hovered.actions, maxActions) / H) * 100}%` }} />
                <div className="nx-tip" style={{ left: `${hoverPct}%` }}>
                  <strong>{hourLabel(hovered.start)}</strong>
                  <span>chat {hovered.chats} · jawab {hovered.replies}</span>
                  <span>PC kaam {hovered.actions} · memory {hovered.memories}</span>
                </div>
              </>
            )}
          </div>

          <div className="nx-chart-foot">
            <span>{n ? hourLabel(buckets[0].start) : ''}</span>
            <span>{n ? hourLabel(buckets[n - 1].start) : ''}</span>
          </div>
        </div>

        <div className="nx-foot">
          <div className="nx-eq-wrap">
            <span className="nx-eq-label">// hourly signal</span>
            <div className="nx-eq">
              {buckets.map((b, i) => (
                <i
                  key={b.start || i}
                  title={`${hourLabel(b.start)} · ${b.chats + b.actions}`}
                  style={{
                    height: `${Math.max(6, ((b.chats + b.actions) / maxTotal) * 100)}%`,
                    '--h': `${190 + (155 * i) / Math.max(1, n - 1)}`,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="nx-hexes">
            {hexes.map((h) => (
              <span className={`nx-hex ${h.ok ? 'ok' : 'bad'}`} key={h.label}>
                <b>{h.label}</b>
                <em>{h.value}</em>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
