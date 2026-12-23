import React, { useEffect, useState } from 'react';
import { Trash2, Plus, Mail, Cpu, Settings, Brain } from 'lucide-react';

export function MemoryDashboard() {
  const [memories, setMemories] = useState([]);
  const [keyInput, setKeyInput] = useState('');
  const [valInput, setValInput] = useState('');

  useEffect(() => {
    fetch('/api/memories')
      .then((r) => r.json())
      .then((d) => setMemories(d.memories || []))
      .catch(() => {});
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    if (!keyInput.trim() || !valInput.trim()) return;
    const res = await fetch('/api/memories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: keyInput.trim(), value: valInput.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setMemories((prev) => [data.memory, ...prev]);
      setKeyInput('');
      setValInput('');
    }
  }

  async function handleDelete(id) {
    await fetch(`/api/memories/${id}`, { method: 'DELETE' });
    setMemories((prev) => prev.filter((m) => m._id !== id));
  }

  return (
    <section className="hud-panel" style={{ gridColumn: 'span 2', overflowY: 'auto' }}>
      <div className="panel-header">
        <span>Memory Dashboard</span>
        <Brain size={14} />
      </div>

      <form onSubmit={handleAdd} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
        <input
          placeholder="Name"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', background: 'rgba(6,12,24,0.85)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
        />
        <input
          placeholder="Value"
          value={valInput}
          onChange={(e) => setValInput(e.target.value)}
          style={{ flex: 1.5, padding: '8px 10px', borderRadius: '8px', background: 'rgba(6,12,24,0.85)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
        />
        <button type="submit" className="icon-btn" title="Add Memory">
          <Plus size={16} />
        </button>
      </form>

      <div className="feed-list">
        {memories.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No saved memories yet. Add one above!</p>
        ) : (
          memories.map((m) => (
            <div key={m._id} className="metric-row" style={{ alignItems: 'center' }}>
              <div>
                <strong style={{ color: 'var(--accent-cyan)' }}>{m.key}:</strong>{' '}
                <span>{m.value}</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => handleDelete(m._id)}>
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function EmailDashboard() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    fetch('/api/gmail/status')
      .then((r) => r.json())
      .then((d) => setConnected(Boolean(d.connected)))
      .catch(() => {});
  }, []);

  return (
    <section className="hud-panel" style={{ gridColumn: 'span 2' }}>
      <div className="panel-header">
        <span>Email Management (Gmail OAuth2)</span>
        <Mail size={14} />
      </div>
      <div className="metric-cards">
        <div className="metric-row">
          <span>Gmail Connection Status</span>
          <span style={{ color: connected ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
            {connected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        {!connected && (
          <a
            href="http://localhost:5000/api/gmail/auth"
            target="_blank"
            rel="noreferrer"
            className="topbar-tab active"
            style={{ textAlign: 'center', textDecoration: 'none', padding: '10px' }}
          >
            Connect Gmail Account
          </a>
        )}
      </div>
    </section>
  );
}

export function AppsDashboard() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    fetch('/api/logs')
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .catch(() => {});
  }, []);

  return (
    <section className="hud-panel" style={{ gridColumn: 'span 2', overflowY: 'auto' }}>
      <div className="panel-header">
        <span>Connected Skills &amp; Automation Logs</span>
        <Cpu size={14} />
      </div>
      <div className="feed-list">
        {logs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No automation logs recorded yet.</p>
        ) : (
          logs.map((log) => (
            <div key={log._id} className="feed-item">
              <div className="feed-item-title">
                {log.action.toUpperCase()} — {log.status}
              </div>
              <div className="feed-item-desc">{log.target}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function SettingsDashboard({
  personality,
  setPersonality,
  isHandsFree,
  onToggleHandsFree,
  backendStatus,
  dbStatus,
}) {
  return (
    <section className="hud-panel" style={{ gridColumn: 'span 2' }}>
      <div className="panel-header">
        <span>AI &amp; System Settings</span>
        <Settings size={14} />
      </div>
      <div className="metric-cards">
        <div className="metric-row">
          <span>Active Character</span>
          <select
            value={personality}
            onChange={(e) => setPersonality(e.target.value)}
            style={{ background: 'var(--bg-secondary)', color: 'var(--accent-cyan)', border: 'none', outline: 'none' }}
          >
            <option value="friendly">Friendly</option>
            <option value="professional">Professional</option>
            <option value="funny">Funny</option>
          </select>
        </div>
        <div className="metric-row">
          <span id="hands-free-label">Hey Jarvis (hands-free)</span>
          <button
            type="button"
            role="switch"
            aria-checked={isHandsFree}
            aria-labelledby="hands-free-label"
            className={`topbar-tab switch-btn ${isHandsFree ? 'active' : ''}`}
            onClick={onToggleHandsFree}
          >
            {isHandsFree ? 'ON' : 'OFF'}
          </button>
        </div>
        <div className="metric-row">
          <span>Backend API</span>
          <span style={{ color: 'var(--accent-emerald)' }}>{backendStatus}</span>
        </div>
        <div className="metric-row">
          <span>MongoDB Database</span>
          <span style={{ color: 'var(--accent-emerald)' }}>{dbStatus}</span>
        </div>
      </div>
    </section>
  );
}
