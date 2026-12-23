import React from 'react';
import { Globe } from 'lucide-react';

const TELEMETRY_FEED = [
  {
    title: 'Neural Core Initialized',
    desc: 'Local Electron shell and Express API bridge active.',
  },
  {
    title: 'Memory Index Ready',
    desc: 'MongoDB connection verified for persistent context.',
  },
  {
    title: 'Security Guardrails',
    desc: 'Permission-based desktop control & audit logging enabled.',
  },
  {
    title: 'Vision & Voice Sync',
    desc: 'Webcam multimodal feed & ElevenLabs female TTS active.',
  },
  {
    title: 'Gmail & Web Bridge',
    desc: 'OAuth2 email automation & Google search tools ready.',
  },
];

export default function GlobePanel() {
  return (
    <section className="hud-panel globe-panel">
      <div className="panel-header">
        <span>Global Telemetry</span>
        <Globe size={14} />
      </div>

      <div className="globe-box">
        <div className="globe-sphere">
          <svg
            viewBox="0 0 200 200"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.75 }}
          >
            <path
              d="M35 65 Q52 45 75 55 Q88 62 80 82 Q68 95 52 90 Q35 82 35 65 Z M95 45 Q125 38 148 58 Q162 78 142 98 Q125 108 112 95 Q95 82 95 45 Z M62 108 Q82 102 92 125 Q88 152 72 158 Q56 145 62 108 Z M122 115 Q148 110 160 130 Q152 155 130 152 Q118 138 122 115 Z"
              fill="rgba(52, 211, 153, 0.55)"
              stroke="#34d399"
              strokeWidth="1.5"
            />
          </svg>
          <div className="globe-grid" />
        </div>
      </div>

      <div className="feed-list">
        {TELEMETRY_FEED.map((item) => (
          <div key={item.title} className="feed-item">
            <div className="feed-item-title">{item.title}</div>
            <div className="feed-item-desc">{item.desc}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: '10px',
          paddingTop: '8px',
          borderTop: '1px solid rgba(56, 189, 248, 0.12)',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.72rem',
          color: 'var(--text-muted)',
        }}
      >
        <span>SYS: WIN11-X64</span>
        <span style={{ color: 'var(--accent-cyan)' }}>NODE: ACTIVE</span>
      </div>
    </section>
  );
}
