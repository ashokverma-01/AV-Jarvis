import React, { useEffect, useState } from 'react';
import { Brain, Cpu, Mail, MessageCircle, Settings } from 'lucide-react';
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
          <button type="button" className="topbar-tab logout-btn" onClick={() => logout().catch(() => {})}>
            Log out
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
        {activeTab === 'Assistant' ? (
          <>
            <GlobePanel />
            <div className="center-col">
              <HologramCore
                onSelectModule={(id) => setActiveTab(id === 'character' ? 'Settings' : id)}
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
            isHandsFree={isHandsFree}
            onToggleHandsFree={() => setHandsFreeSignal((s) => s + 1)}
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
