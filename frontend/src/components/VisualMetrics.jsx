import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity } from 'lucide-react';
import { getActivity } from '../services/api.js';

const REFRESH_MS = 60000;
const W = 480;
const H = 120;

function hourLabel(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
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
  const day = useMemo(
    () => buckets.reduce((sum, b) => ({ chats: sum.chats + b.chats, actions: sum.actions + b.actions }), { chats: 0, actions: 0 }),
    [buckets]
  );
  const maxChats = Math.max(1, ...buckets.map((b) => b.chats));
  const maxActions = Math.max(1, ...buckets.map((b) => b.actions));
  const slot = W / Math.max(1, buckets.length);

  const handleMove = (event) => {
    const box = chartRef.current?.getBoundingClientRect();
    if (!box || !buckets.length) return;
    const pos = (event.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(buckets.length - 1, Math.floor(pos * buckets.length))));
  };

  const hovered = hover !== null ? buckets[hover] : null;

  const tiles = [
    { label: 'Chat messages', value: totals?.chatMessages, hint: `${day.chats} aaj 24 ghante me`, color: 'var(--neon-cyan)' },
    { label: 'PC kaam', value: totals?.pcActions, hint: `${day.actions} aaj 24 ghante me`, color: 'var(--danger-red)' },
    { label: 'Conversations', value: totals?.conversations, hint: 'alag-alag sessions', color: '#a78bfa' },
    { label: 'Memory saved', value: totals?.memoriesSaved, hint: 'Taniya ne yaad rakha', color: 'var(--danger-amber)' },
  ];

  const chips = [
    { label: 'API', value: backendStatus, ok: backendStatus === 'online' },
    { label: 'DB', value: dbStatus, ok: dbStatus === 'connected' },
    { label: 'Voice', value: 'ElevenLabs', ok: true },
    { label: 'AI', value: 'Gemini', ok: true },
  ];

  return (
    <section className="hud-panel metrics-panel dx-panel">
      <div className="panel-header">
        <span>Visual Core &amp; Diagnostics</span>
        <Activity size={14} />
      </div>

      <div className="dx-body">
        <div className="dx-tiles">
          {tiles.map((t) => (
            <div className="dx-tile" key={t.label} style={{ '--tile': t.color }}>
              <span className="dx-tile-label">{t.label}</span>
              <span className="dx-tile-value">{error && t.value === undefined ? '--' : t.value ?? '…'}</span>
              <span className="dx-tile-hint">{t.hint}</span>
            </div>
          ))}
        </div>

        <div className="dx-chips">
          {chips.map((c) => (
            <span className={`dx-chip ${c.ok ? 'ok' : 'bad'}`} key={c.label}>
              <i className="dx-dot" />
              <b>{c.label}</b> {c.value}
            </span>
          ))}
        </div>

        <div
          ref={chartRef}
          className="dx-chart"
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
          onTouchMove={(event) => handleMove(event.touches[0])}
          onTouchEnd={() => setHover(null)}
        >
          <div className="dx-chart-head">
            <span>Last 24 hours</span>
            <span className="dx-legend"><i className="lg-chat" />chat <i className="lg-act" />PC kaam</span>
          </div>
          <svg className="dx-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {[30, 60, 90].map((y) => (
              <line key={y} x1="0" x2={W} y1={y} y2={y} className="dx-grid" />
            ))}
            {buckets.map((b, i) => {
              const x = i * slot + slot * 0.2;
              const w = slot * 0.6;
              const ch = (b.chats / maxChats) * (H - 6);
              const ah = (b.actions / maxActions) * (H - 6);
              return (
                <g key={i} className={hover === i ? 'dx-col on' : 'dx-col'}>
                  <rect x={x} y={H - ch} width={w} height={ch} className="dx-bar-chat" />
                  <rect x={x + w * 0.25} y={H - ah} width={w * 0.5} height={ah} className="dx-bar-act" />
                </g>
              );
            })}
          </svg>
          {hovered && (
            <div className="dx-tip" style={{ left: `${((hover + 0.5) / buckets.length) * 100}%` }}>
              <strong>{hourLabel(hovered.start)}</strong>
              <span>chat {hovered.chats} · jawab {hovered.replies}</span>
              <span>PC kaam {hovered.actions} · memory {hovered.memories}</span>
            </div>
          )}
          <div className="dx-chart-foot">
            <span>{buckets.length ? hourLabel(buckets[0].start) : ''}</span>
            <span>{buckets.length ? hourLabel(buckets[buckets.length - 1].start) : ''}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
