import React, { useEffect, useState } from 'react';
import { Brain, Sparkles, UserCheck, Cpu } from 'lucide-react';
import '../styles/avatarFace.css';

const MODULES = [
  { id: 'Memory', label: 'MEMORY', color: 'cyan', icon: Brain },
  { id: 'Apps', label: 'SKILLS', color: 'green', icon: Sparkles },
  { id: 'character', label: 'CHARACTER', color: 'red', icon: UserCheck },
  { id: 'Settings', label: 'SYSTEM', color: 'blue', icon: Cpu },
];

// Photo is 1024x1024. Coordinates below are in that space.
const EYE_LEFT = { x: 357, y: 414, w: 150, h: 66 };
const EYE_RIGHT = { x: 517, y: 414, w: 150, h: 66 };
// Only a thin strip around the lips moves when speaking. The chin and jaw stay still.
const LIP_Y = 592; // top of the moving strip (just above the lower lip)
const LIP_H = 34; // strip height, covers the lower lip only
const LIP_X = 440; // left edge of the mouth area
const LIP_W = 144; // width of the mouth area
const LIP_MOVE = 0.4; // lip travels this fraction of the open amount
// Shift in photo units (about 7px on screen). The eye boxes are wider than
// the eye plus this shift, so no part of an eye is cut off.
const GAZE_SHIFT = { left: -36, center: 0, right: 36 };

// Eyes slide sideways for gaze; the mouth opens and closes while speaking.
// Only the eye and mouth areas move, the head stays still.
function AvatarFace({ src, isSpeaking, gaze, active = true }) {
  const [open, setOpen] = useState(0);

  useEffect(() => {
    if (!isSpeaking || !active) {
      setOpen(0);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      // 0..30 units (about 5px on screen), ~5 open/close cycles per second
      setOpen(15 + 15 * Math.sin(((now - start) / 100) * Math.PI));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isSpeaking, active]);

  const shift = GAZE_SHIFT[gaze] ?? 0;
  const eyeStyle = { transform: `translateX(${shift}px)`, transition: 'transform 0.35s ease' };
  const lipDrop = open * LIP_MOVE; // 0..12 units, about 2px on screen
  const mouthCy = LIP_Y + 4 + lipDrop / 2;

  // Head turn: the whole face (eyes, mouth, hair) rotates a little in 3D.
  // Positive angle turns the face to the viewer's left.
  const turn = gaze === 'left' ? 16 : gaze === 'right' ? -16 : 0;
  const turnStyle = { transform: `perspective(700px) rotateY(${turn}deg)`, transition: 'transform 0.5s ease' };

  return (
    <div className="avatar-turn" style={turnStyle}>
    <div className="avatar-face">
      <img src={src} alt="AV JARVIS Holographic Avatar" className="holo-avatar-img" draggable="false" />
      <svg className="avatar-overlay" viewBox="0 0 1024 1024" aria-hidden="true">
        <defs>
          <clipPath id="clip-eye-l">
            <rect x={EYE_LEFT.x} y={EYE_LEFT.y} width={EYE_LEFT.w} height={EYE_LEFT.h} />
          </clipPath>
          <clipPath id="clip-eye-r">
            <rect x={EYE_RIGHT.x} y={EYE_RIGHT.y} width={EYE_RIGHT.w} height={EYE_RIGHT.h} />
          </clipPath>
          <clipPath id="clip-lips">
            <rect x={LIP_X} y={LIP_Y} width={LIP_W} height={LIP_H} />
          </clipPath>
        </defs>

        {/* eyes: copy of the photo inside each eye box, shifted for gaze */}
        <g clipPath="url(#clip-eye-l)">
          <image href={src} x="0" y="0" width="1024" height="1024" style={eyeStyle} />
        </g>
        <g clipPath="url(#clip-eye-r)">
          <image href={src} x="0" y="0" width="1024" height="1024" style={eyeStyle} />
        </g>

        {/* mouth: thin dark gap that opens between the lips */}
        {isSpeaking && (
          <ellipse cx="512" cy={mouthCy} rx="40" ry={lipDrop / 2 + 2} fill="#02101c" opacity="0.9" />
        )}

        {/* lower lip only: a small strip of the photo moved down while speaking */}
        <g clipPath="url(#clip-lips)">
          <image href={src} x="0" y="0" width="1024" height="1024" transform={`translate(0 ${isSpeaking ? lipDrop : 0})`} />
        </g>
      </svg>
    </div>
    </div>
  );
}

export default function HologramCore({ onSelectModule, isSpeaking = false, gaze = 'center', active = true }) {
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
          <div className="avatar-rings" aria-hidden="true">
            <span className="ring ring-outer" />
            <span className="ring ring-inner" />
          </div>
          <AvatarFace src="/jarvis-avatar.jpg" isSpeaking={isSpeaking} gaze={gaze} active={active} />
        </div>
      </div>
    </section>
  );
}
