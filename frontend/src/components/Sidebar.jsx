import React from 'react';
import {
  MessageSquare,
  Brain,
  Mail,
  Cpu,
  History,
  Settings,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'apps', label: 'Connected Apps', icon: Cpu },
  { id: 'history', label: 'Automation Logs', icon: History },
  { id: 'settings', label: 'AI Settings', icon: Settings },
];

export default function Sidebar({ activeTab, onSelectTab }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-dot" />
        <span className="brand-title">AV JARVIS AI</span>
      </div>

      <nav className="nav-list">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-item ${activeTab === id ? 'active' : ''}`}
            onClick={() => onSelectTab(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
