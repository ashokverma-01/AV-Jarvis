import React, { useEffect, useRef } from 'react';
import { Globe } from 'lucide-react';
import '../styles/globeTelemetry.css';

// A neon dot-grid globe drawn in code, so it uses the project's cyan and red colors.
const GLOBE_MERIDIANS = [-60, -30, 0, 30, 60];
const GLOBE_PARALLELS = [-60, -30, 0, 30, 60];

function NeonGlobe() {
  const dots = [];
  for (let lat = -75; lat <= 75; lat += 15) {
    for (let lon = -90; lon <= 90; lon += 12) {
      const phi = (lat * Math.PI) / 180;
      const lam = (lon * Math.PI) / 180;
      const x = 100 + 88 * Math.cos(phi) * Math.sin(lam);
      const y = 100 - 88 * Math.sin(phi);
      const depth = Math.cos(phi) * Math.cos(lam); // front-facing dots are brighter
      if (depth > 0.05) dots.push(<circle key={`${lat}-${lon}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(0.9 + depth * 0.9).toFixed(2)} />);
    }
  }
  return (
    <svg className="gt-earth-svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="gt-sphere" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#0b3b66" />
          <stop offset="100%" stopColor="#02101c" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="88" fill="url(#gt-sphere)" />
      <g fill="none" stroke="#00e5ff" strokeOpacity="0.28" strokeWidth="0.8">
        {GLOBE_MERIDIANS.map((deg) => (
          <ellipse key={`m${deg}`} cx="100" cy="100" rx={Math.abs(Math.sin((deg * Math.PI) / 180)) * 88 || 0.01} ry="88" />
        ))}
        {GLOBE_PARALLELS.map((deg) => {
          const r = Math.cos((deg * Math.PI) / 180) * 88;
          const cy = 100 - Math.sin((deg * Math.PI) / 180) * 88;
          return <ellipse key={`p${deg}`} cx="100" cy={cy.toFixed(1)} rx={r.toFixed(1)} ry={(r * 0.18).toFixed(1)} />;
        })}
      </g>
      <g fill="#00e5ff" opacity="0.9">{dots}</g>
      <circle cx="150" cy="70" r="2.6" fill="#ff2d55" />
    </svg>
  );
}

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

// One full sway every 14 seconds, driven by JS so it runs on every screen.
const SWAY_MS = 14000;
// Amplitude in percent of the photo width, so it scales with the globe size.
const SWAY_PCT = 6.25;

export default function GlobePanel({ active = true }) {
  const earthRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined; // power off: the sway stops where it is
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const x = SWAY_PCT * Math.sin(((now - start) / SWAY_MS) * Math.PI * 2);
      if (earthRef.current) earthRef.current.style.transform = `translateX(${x.toFixed(2)}%)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return (
    <section className="hud-panel globe-panel gt-panel">
      <div className="panel-header">
        <span>Global Telemetry</span>
        <Globe size={14} />
      </div>

      <div className="gt-globe">
        <div className="gt-earth">
          <div ref={earthRef} className="gt-earth-move">
            <NeonGlobe />
          </div>
        </div>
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
