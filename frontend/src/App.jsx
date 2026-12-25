import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Brain, Cpu, Mail, MessageCircle, Settings } from 'lucide-react';
import GlobePanel from './components/GlobePanel.jsx';
import HologramCore from './components/HologramCore.jsx';
import VisualMetrics from './components/VisualMetrics.jsx';
import ChatPanel from './components/ChatPanel.jsx';
// Dashboards load on first open, so the Assistant screen starts faster
const MemoryDashboard = lazy(() => import('./components/Dashboards.jsx').then((m) => ({ default: m.MemoryDashboard })));
const EmailDashboard = lazy(() => import('./components/Dashboards.jsx').then((m) => ({ default: m.EmailDashboard })));
const AppsDashboard = lazy(() => import('./components/Dashboards.jsx').then((m) => ({ default: m.AppsDashboard })));
const SettingsDashboard = lazy(() => import('./components/Dashboards.jsx').then((m) => ({ default: m.SettingsDashboard })));
import { checkBackendHealth, logout } from './services/api.js';
import './styles/power.css';
import { setStill } from './utils/powerStill.js';

const TABS = [
  { name: 'Assistant', icon: MessageCircle },
  { name: 'Memory', icon: Brain },
  { name: 'Email', icon: Mail },
  { name: 'Apps', icon: Cpu },
  { name: 'Settings', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('Assistant');
  const [backendStatus, setBackendStatus] = useState('checking');
  const [dbStatus, setDbStatus] = useState('unknown');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isHandsFree, setIsHandsFree] = useState(false);
  const [handsFreeSignal, setHandsFreeSignal] = useState(0);
  const [personality, setPersonality] = useState('friendly');
  const [gaze, setGaze] = useState('center');
  const gazeTimer = useRef(null);
  // Power switch: OFF stops the screen animations, the voice and the live refresh (server jobs keep running)
  const [power, setPower] = useState(() => localStorage.getItem('taniya_power') !== 'off');

  useEffect(() => {
    localStorage.setItem('taniya_power', power ? 'on' : 'off');
    document.body.classList.toggle('power-off', !power);
    setStill(!power);
  }, [power]);

  // "left mein dekho" / "right m dekh" moves Taniya's eyes, then they return to centre.
  const handleUserText = useCallback((text) => {
    const t = text.toLowerCase();
    if (!/dekh/.test(t)) return;
    let next = null;
    if (/\b(left|baye|bayen|baayen|bae)\b/.test(t)) next = 'left';
    else if (/\b(right|daye|dayen|daayen|dae)\b/.test(t)) next = 'right';
    else if (/\b(seedha|samne|front|center|centre)\b/.test(t)) next = 'center';
    if (!next) return;
    setGaze(next);
    clearTimeout(gazeTimer.current);
    if (next !== 'center') gazeTimer.current = setTimeout(() => setGaze('center'), 5000);
  }, []);

  useEffect(() => {
    let mounted = true;
    checkBackendHealth()
      .then((data) => {
        if (!mounted) return;
        setBackendStatus('online');
        setDbStatus(data.database || 'disconnected');
      })
      .catch(() => {
        if (!mounted) return;
        setBackendStatus('offline');
        setDbStatus('disconnected');
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="hud-shell">
      <header className="hud-topbar">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-title">AV JARVIS AI</span>
        </div>

        <div className="topbar-nav">
          <nav className="tab-bar" aria-label="Main menu">
            {TABS.map(({ name, icon: Icon }) => (
              <button
                key={name}
                type="button"
                className={`topbar-tab ${activeTab === name ? 'active' : ''}`}
                aria-current={activeTab === name ? 'page' : undefined}
                onClick={() => setActiveTab(name)}
              >
                <Icon className="tab-icon" size={20} aria-hidden="true" />
                <span>{name}</span>
              </button>
            ))}
          </nav>
          <button
            type="button"
            className={`power-btn ${power ? '' : 'off'}`}
            aria-pressed={power}
            onClick={() => setPower((p) => !p)}
            title={power ? 'Power off: stop screen and voice' : 'Power on: start Taniya'}
          >
            <span className="power-dot" />
            <span className="power-label">{power ? 'Power ON' : 'Power OFF'}</span>
            <span className="power-short">{power ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="status-group">
          <div className="status-pill">
            <span
              className={`status-indicator ${
                backendStatus === 'online' ? 'online' : 'offline'
              }`}
            />
            <span>API: {backendStatus}</span>
          </div>

          <div className="status-pill">
            <span
              className={`status-indicator ${
                dbStatus === 'connected' ? 'online' : 'offline'
              }`}
            />
            <span>DB: {dbStatus}</span>
          </div>
        </div>
      </header>

      <main className={`hud-grid ${activeTab === 'Assistant' ? '' : 'dashboard-open'}`}>
        <GlobePanel active={power} />
        {activeTab === 'Assistant' ? (
          <div className="center-col">
            <HologramCore
              onSelectModule={(id) => setActiveTab(id === 'character' ? 'Settings' : id)}
              isSpeaking={isSpeaking}
              gaze={gaze}
              active={power}
            />
            <VisualMetrics backendStatus={backendStatus} dbStatus={dbStatus} active={power} />
          </div>
        ) : (
          <Suspense fallback={<section className="hud-panel dashboard-panel" />}>
            {activeTab === 'Memory' ? (
              <MemoryDashboard />
            ) : activeTab === 'Email' ? (
              <EmailDashboard />
            ) : activeTab === 'Apps' ? (
              <AppsDashboard />
            ) : (
              <SettingsDashboard
                personality={personality}
                setPersonality={setPersonality}
                isHandsFree={isHandsFree}
                onToggleHandsFree={() => setHandsFreeSignal((s) => s + 1)}
                power={power}
                onTogglePower={() => setPower((p) => !p)}
                onLogout={() => logout().catch(() => {})}
                backendStatus={backendStatus}
                dbStatus={dbStatus}
              />
            )}
          </Suspense>
        )}

        <ChatPanel
          active={power}
          onSpeakingChange={setIsSpeaking}
          onUserText={handleUserText}
          handsFreeSignal={handsFreeSignal}
          onHandsFreeChange={setIsHandsFree}
          personality={personality}
        />
      </main>
    </div>
  );
}
