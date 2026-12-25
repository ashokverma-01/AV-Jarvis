import React from 'react';
import { Globe } from 'lucide-react';
import '../styles/globeTelemetry.css';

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

// Latitude lines (horizontal ellipses) and longitude lines (vertical ellipses) on a unit sphere of radius 88.
const PARALLELS = [-60, -30, 0, 30, 60].map((lat) => {
  const r = Math.sin(((90 - Math.abs(lat)) * Math.PI) / 180) * 88;
  return { y: 100 - Math.sin((lat * Math.PI) / 180) * 88, r };
});
const MERIDIANS = [0, 30, 60, 90, 120, 150];

export default function GlobePanel() {
  return (
    <section className="hud-panel globe-panel gt-panel">
      <div className="panel-header">
        <span>Global Telemetry</span>
        <Globe size={14} />
      </div>

      <div className="gt-globe">
        <svg className="gt-sphere" viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <radialGradient id="gt-shade" cx="35%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.55" />
              <stop offset="60%" stopColor="#1e3a8a" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#020617" stopOpacity="1" />
            </radialGradient>
            <clipPath id="gt-clip">
              <circle cx="100" cy="100" r="88" />
            </clipPath>
          </defs>

          <circle cx="100" cy="100" r="88" fill="url(#gt-shade)" />

          <g clipPath="url(#gt-clip)">
            <g className="gt-lines">
              {MERIDIANS.map((a) => (
                <ellipse key={a} cx="100" cy="100" rx={Math.abs(Math.cos((a * Math.PI) / 180)) * 88} ry="88" />
              ))}
              {PARALLELS.map((p) => (
                <ellipse key={p.y} cx="100" cy={p.y} rx={p.r} ry={p.r * 0.18} />
              ))}
            </g>

            <path
              className="gt-land"
              d="M35 65 Q52 45 75 55 Q88 62 80 82 Q68 95 52 90 Q35 82 35 65 Z M95 45 Q125 38 148 58 Q162 78 142 98 Q125 108 112 95 Q95 82 95 45 Z M62 108 Q82 102 92 125 Q88 152 72 158 Q56 145 62 108 Z M122 115 Q148 110 160 130 Q152 155 130 152 Q118 138 122 115 Z"
            />

            <rect className="gt-scan" x="0" y="0" width="200" height="6" />
          </g>

          <circle cx="100" cy="100" r="88" className="gt-rim" fill="none" />
        </svg>
        <div className="gt-orbit" />
      </div>

      <div className="gt-feed">
        {TELEMETRY_FEED.map((item) => (
          <div key={item.title} className="gt-item">
            <i className="gt-dot" />
            <div className="gt-item-body">
              <div className="gt-item-title">{item.title}</div>
              <div className="gt-item-desc">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="gt-foot">
        <span>SYS: WIN11-X64</span>
        <span className="gt-live">
          <i />
          NODE: ACTIVE
        </span>
      </div>
    </section>
  );
}
