import React from 'react';
import { Brain, Sparkles, UserCheck, Cpu } from 'lucide-react';

const MODULES = [
  { id: 'Memory', label: 'MEMORY', color: 'cyan', icon: Brain },
  { id: 'Apps', label: 'SKILLS', color: 'green', icon: Sparkles },
  { id: 'character', label: 'CHARACTER', color: 'red', icon: UserCheck },
  { id: 'Settings', label: 'SYSTEM', color: 'blue', icon: Cpu },
];

export default function HologramCore({ onSelectModule, isSpeaking = false }) {
  return (
    <section className="hud-panel core-panel">
      <div className="panel-header">
        <span>Jarvis Neural Core</span>
        <span>v1.0</span>
      </div>

      <div className="hologram-stage">
        <div className="node-stack">
          {MODULES.map(({ id, label, color, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`hud-node ${color}`}
              onClick={() => onSelectModule?.(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <svg className="circuit-svg" viewBox="0 0 140 200" preserveAspectRatio="none" fill="none">
          <path d="M0 24 H64 L98 90 H140" stroke="#38bdf8" strokeWidth="2.2" strokeOpacity="0.55" />
          <path d="M0 74 H54 L92 96 H140" stroke="#10b981" strokeWidth="2.2" strokeOpacity="0.55" />
          <path d="M0 124 H54 L92 104 H140" stroke="#f43f5e" strokeWidth="2.2" strokeOpacity="0.55" />
          <path d="M0 174 H64 L98 110 H140" stroke="#3b82f6" strokeWidth="2.2" strokeOpacity="0.55" />

          <path className="circuit-flow flow-1" d="M0 24 H64 L98 90 H140" stroke="#7dd3fc" strokeWidth="3.5" strokeLinecap="round" />
          <path className="circuit-flow flow-2" d="M0 74 H54 L92 96 H140" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
          <path className="circuit-flow flow-3" d="M0 124 H54 L92 104 H140" stroke="#fb7185" strokeWidth="3.5" strokeLinecap="round" />
          <path className="circuit-flow flow-4" d="M0 174 H64 L98 110 H140" stroke="#60a5fa" strokeWidth="3.5" strokeLinecap="round" />
        </svg>

        <div className="avatar-card">
          <svg
            className="inner-circuit-svg"
            viewBox="0 0 260 220"
            preserveAspectRatio="none"
            fill="none"
          >
            <path d="M0 100 H4 V216 H124 V178" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.45" />
            <path d="M0 106 H8 V212 H128 V178" stroke="#10b981" strokeWidth="2" strokeOpacity="0.45" />
            <path d="M0 112 H12 V208 H132 V178" stroke="#f43f5e" strokeWidth="2" strokeOpacity="0.45" />
            <path d="M0 118 H16 V204 H136 V178" stroke="#3b82f6" strokeWidth="2" strokeOpacity="0.45" />

            <path className="circuit-flow flow-1" d="M0 100 H4 V216 H124 V178" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
            <path className="circuit-flow flow-2" d="M0 106 H8 V212 H128 V178" stroke="#34d399" strokeWidth="3" strokeLinecap="round" />
            <path className="circuit-flow flow-3" d="M0 112 H12 V208 H132 V178" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" />
            <path className="circuit-flow flow-4" d="M0 118 H16 V204 H136 V178" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <img
            src="/jarvis-avatar.jpg"
            alt="AV JARVIS Holographic Avatar"
            className={`holo-avatar-img ${isSpeaking ? 'speaking' : ''}`}
          />
        </div>
      </div>
    </section>
  );
}
