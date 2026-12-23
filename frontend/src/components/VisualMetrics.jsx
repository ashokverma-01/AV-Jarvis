import React from 'react';
import { Activity } from 'lucide-react';

const BARS = [
  { height: 54, gradient: 'linear-gradient(180deg, #7dd3fc 0%, #0284c7 100%)', glow: 'rgba(56, 189, 248, 0.55)' },
  { height: 86, gradient: 'linear-gradient(180deg, #6ee7b7 0%, #059669 100%)', glow: 'rgba(16, 185, 129, 0.55)' },
  { height: 68, gradient: 'linear-gradient(180deg, #c4b5fd 0%, #7c3aed 100%)', glow: 'rgba(139, 92, 246, 0.55)' },
  { height: 108, gradient: 'linear-gradient(180deg, #fda4af 0%, #e11d48 100%)', glow: 'rgba(244, 63, 94, 0.55)' },
  { height: 76, gradient: 'linear-gradient(180deg, #fcd34d 0%, #d97706 100%)', glow: 'rgba(245, 158, 11, 0.55)' },
  { height: 94, gradient: 'linear-gradient(180deg, #93c5fd 0%, #2563eb 100%)', glow: 'rgba(59, 130, 246, 0.55)' },
];

export default function VisualMetrics({ backendStatus, dbStatus }) {
  return (
    <section className="hud-panel metrics-panel">
      <div className="panel-header">
        <span>Visual Core &amp; Diagnostics</span>
        <Activity size={14} />
      </div>

      <div className="metrics-body">
        <div className="iso-bars" aria-label="Neural Activity">
          {BARS.map((bar, idx) => (
            <div
              key={idx}
              className="iso-bar"
              style={{
                height: `${bar.height}px`,
                background: bar.gradient,
                boxShadow: `0 0 18px ${bar.glow}`,
                animationDelay: `${idx * 0.14}s`,
              }}
            />
          ))}
        </div>

        <div className="metric-cards">
          <div className="metric-row">
            <span style={{ color: 'var(--text-muted)' }}>Express API</span>
            <span style={{ color: 'var(--accent-cyan)' }}>{backendStatus}</span>
          </div>
          <div className="metric-row">
            <span style={{ color: 'var(--text-muted)' }}>MongoDB</span>
            <span style={{ color: 'var(--accent-emerald)' }}>{dbStatus}</span>
          </div>
          <div className="metric-row">
            <span style={{ color: 'var(--text-muted)' }}>Voice Engine</span>
            <span style={{ color: '#a78bfa' }}>ElevenLabs + WebSpeech</span>
          </div>
          <div className="metric-row">
            <span style={{ color: 'var(--text-muted)' }}>AI Brain</span>
            <span style={{ color: '#38bdf8' }}>Gemini Vision + Tools</span>
          </div>
        </div>
      </div>
    </section>
  );
}
