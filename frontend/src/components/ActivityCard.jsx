import React from 'react';
import {
  AppWindow,
  Calendar,
  Camera,
  Clipboard,
  Cpu,
  FileText,
  FolderSearch,
  Globe,
  Mail,
  MessageCircle,
  Newspaper,
  Search,
  Sun,
  Volume2,
  XSquare,
} from 'lucide-react';

const ACTIONS = {
  open_website: { label: 'Opened website', icon: Globe },
  open_application: { label: 'Opened app', icon: AppWindow },
  open_file: { label: 'Opened file', icon: FileText },
  close_window: { label: 'Closed window', icon: XSquare },
  search_files: { label: 'Searched files', icon: FolderSearch },
  google_search: { label: 'Google search', icon: Search },
  youtube_search: { label: 'YouTube search', icon: Search },
  open_calendar: { label: 'Opened calendar', icon: Calendar },
  whatsapp_message: { label: 'WhatsApp message', icon: MessageCircle },
  read_clipboard: { label: 'Read clipboard', icon: Clipboard },
  take_screenshot: { label: 'Took screenshot', icon: Camera },
  gmail_read: { label: 'Checked Gmail', icon: Mail },
  gmail_send: { label: 'Sent email', icon: Mail },
  instagram_read: { label: 'Checked Instagram', icon: MessageCircle },
  news_read: { label: 'Checked news', icon: Newspaper },
};

function describeAction(action) {
  if (ACTIONS[action]) return ACTIONS[action];
  const words = action.replace(/_/g, ' ');
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  if (action.startsWith('volume')) return { label, icon: Volume2 };
  if (action.startsWith('brightness')) return { label, icon: Sun };
  return { label, icon: Cpu };
}

function describeTarget({ action, target = '' }) {
  if (action === 'search_files' && target.includes(':')) {
    const [folder, ...query] = target.split(':');
    return `"${query.join(':')}" in ${folder}`;
  }
  if (action === 'gmail_read') return `${target.replace('count:', '')} emails`;
  if (action === 'instagram_read') return `${target.replace('count:', '')} chats`;
  if (/^(volume|brightness)/.test(action) && /^\d+$/.test(target)) return `${target}%`;
  if (/^[a-z]:\\/i.test(target)) return target.split('\\').pop();
  return target;
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

export default function ActivityCard({ log }) {
  const { label, icon: Icon } = describeAction(log.action);
  return (
    <li className="activity-card">
      <span className="activity-icon">
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="activity-text">
        <strong>{label}</strong>
        <span className="activity-target" title={log.target}>
          {describeTarget(log)}
        </span>
        <time dateTime={log.createdAt}>{formatTime(log.createdAt)}</time>
      </div>
      <span className={`activity-status ${log.status}`}>
        {log.status === 'success' ? 'Done' : log.status === 'blocked' ? 'Blocked' : 'Failed'}
      </span>
    </li>
  );
}
