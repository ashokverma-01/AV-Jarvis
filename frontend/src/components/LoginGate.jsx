import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { getLoginStatus, login, LOGGED_OUT_EVENT } from '../services/api.js';

export default function LoginGate({ children }) {
  const [status, setStatus] = useState('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    const showLogin = () => setStatus('loggedOut');
    window.addEventListener(LOGGED_OUT_EVENT, showLogin);
    getLoginStatus()
      .then((data) => {
        setStatus(data.loggedIn ? 'loggedIn' : 'loggedOut');
        if (!data.passwordSet) setError('Password is not set on the server yet.');
      })
      .catch(() => {
        setStatus('loggedOut');
        setError('Server is not reachable. Wait a minute and reload.');
      });
    return () => window.removeEventListener(LOGGED_OUT_EVENT, showLogin);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSending(true);
    setError('');
    try {
      await login(password);
      setPassword('');
      setStatus('loggedIn');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSending(false);
    }
  }

  if (status === 'loggedIn') return children;

  return (
    <div className="login-screen">
      {status === 'checking' ? (
        <p role="status">Loading...</p>
      ) : (
        <form className="hud-panel login-card" onSubmit={handleSubmit}>
          <div className="panel-header">
            <span>Taniya Login</span>
            <Lock size={14} />
          </div>
          <label htmlFor="taniya-password">Password</label>
          <input
            id="taniya-password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="topbar-tab active" disabled={isSending}>
            {isSending ? 'Checking...' : 'Log in'}
          </button>
        </form>
      )}
    </div>
  );
}
