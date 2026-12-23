import React, { useEffect, useState } from 'react';
import GlobePanel from './components/GlobePanel.jsx';
import HologramCore from './components/HologramCore.jsx';
import VisualMetrics from './components/VisualMetrics.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import {
  MemoryDashboard,
  EmailDashboard,
  AppsDashboard,
  SettingsDashboard,
} from './components/Dashboards.jsx';
import { checkBackendHealth, logout } from './services/api.js';

const TABS = ['Assistant', 'Memory', 'Email', 'Apps', 'Settings'];

export default function App() {
  const [activeTab, setActiveTab] = useState('Assistant');
  const [backendStatus, setBackendStatus] = useState('checking');
  const [dbStatus, setDbStatus] = useState('unknown');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isHandsFree, setIsHandsFree] = useState(false);
  const [handsFreeSignal, setHandsFreeSignal] = useState(0);
  const [personality, setPersonality] = useState('friendly');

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

        <nav className="topbar-nav">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`topbar-tab ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            className={`topbar-tab ${isHandsFree ? 'active' : ''}`}
            onClick={() => setHandsFreeSignal((s) => s + 1)}
            style={
              isHandsFree
                ? { borderColor: '#10b981', color: '#6ee7b7', background: 'rgba(16, 185, 129, 0.16)' }
                : undefined
            }
          >
            {isHandsFree ? 'HEY JARVIS: ON' : 'HANDS-FREE: OFF'}
          </button>
          <select
            value={personality}
            onChange={(e) => setPersonality(e.target.value)}
            className="topbar-tab"
            style={{ background: 'rgba(6, 12, 24, 0.9)', color: '#7dd3fc', borderColor: 'rgba(56, 189, 248, 0.35)' }}
            title="Select Jarvis Character"
          >
            <option value="friendly">Character: Friendly</option>
            <option value="professional">Character: Professional</option>
            <option value="funny">Character: Funny</option>
          </select>
          <button type="button" className="topbar-tab" onClick={() => logout().catch(() => {})}>
            Log out
          </button>
        </nav>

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

      <main className="hud-grid">
        {activeTab === 'Assistant' ? (
          <>
            <GlobePanel />
            <div className="center-col">
              <HologramCore
                onSelectModule={(id) => {
                  if (id === 'character') {
                    const order = ['friendly', 'professional', 'funny'];
                    setPersonality((prev) => order[(order.indexOf(prev) + 1) % order.length]);
                  } else {
                    setActiveTab(id);
                  }
                }}
                isSpeaking={isSpeaking}
              />
              <VisualMetrics backendStatus={backendStatus} dbStatus={dbStatus} />
            </div>
          </>
        ) : activeTab === 'Memory' ? (
          <MemoryDashboard />
        ) : activeTab === 'Email' ? (
          <EmailDashboard />
        ) : activeTab === 'Apps' ? (
          <AppsDashboard />
        ) : (
          <SettingsDashboard
            personality={personality}
            setPersonality={setPersonality}
            backendStatus={backendStatus}
            dbStatus={dbStatus}
          />
        )}

        <ChatPanel
          onSpeakingChange={setIsSpeaking}
          handsFreeSignal={handsFreeSignal}
          onHandsFreeChange={setIsHandsFree}
          personality={personality}
        />
      </main>
    </div>
  );
}
