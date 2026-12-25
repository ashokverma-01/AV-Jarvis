import React from 'react';
import { Globe } from 'lucide-react';
import earthImg from '../assets/globe-earth.webp';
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

export default function GlobePanel() {
  return (
    <section className="hud-panel globe-panel gt-panel">
      <div className="panel-header">
        <span>Global Telemetry</span>
        <Globe size={14} />
      </div>

      <div className="gt-globe">
        <div className="gt-earth">
          <img src={earthImg} alt="" aria-hidden="true" draggable="false" />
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
