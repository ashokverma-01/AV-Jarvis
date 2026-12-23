import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { getLoginStatus, login, verifyCode, LOGGED_OUT_EVENT } from '../services/api.js';

const CODE_LENGTH = 6;

export default function LoginGate({ children }) {
  const [status, setStatus] = useState('checking');
  const [usesEmailCode, setUsesEmailCode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [sentCode, setSentCode] = useState(null);
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const codeInputRef = useRef(null);

  useEffect(() => {
    const showLogin = () => setStatus('loggedOut');
    window.addEventListener(LOGGED_OUT_EVENT, showLogin);
    getLoginStatus()
      .then((data) => {
        setUsesEmailCode(Boolean(data.emailCode));
        setStatus(data.loggedIn ? 'loggedIn' : 'loggedOut');
        if (!data.passwordSet) setError('Password is not set on the server yet.');
      })
      .catch(() => {
        setStatus('loggedOut');
        setError('Server is not reachable. Wait a minute and reload.');
      });
    return () => window.removeEventListener(LOGGED_OUT_EVENT, showLogin);
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  function goBack() {
    setSentCode(null);
    setCode('');
    setError('');
  }

  async function run(action) {
    setIsSending(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSending(false);
    }
  }

  const finishLogin = () => {
    goBack();
    setPassword('');
    setIsPasswordShown(false);
    setStatus('loggedIn');
  };

  const submitPassword = () =>
    run(async () => {
      const data = await login(email, password);
      if (data.loggedIn) return finishLogin();
      setCode('');
      setSentCode(data);
      setSecondsLeft(data.resendAfter);
    });

  const submitCode = (value) =>
    run(async () => {
      try {
        await verifyCode(sentCode.challenge, value);
      } catch (err) {
        setCode('');
        codeInputRef.current?.focus();
        throw err;
      }
      finishLogin();
    });

  function handleCodeChange(event) {
    const digits = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH && !isSending) submitCode(digits);
  }

  if (status === 'loggedIn') return children;

  if (status === 'checking') {
    return (
      <div className="login-screen">
        <p role="status">Loading...</p>
      </div>
    );
  }

  return (
    <div className="login-screen">
      <form
        className="login-card"
        onSubmit={(event) => {
          event.preventDefault();
          if (sentCode) submitCode(code);
          else submitPassword();
        }}
      >
        <img className="login-avatar" src="/jarvis-avatar.jpg" alt="" />
        <p className="login-brand">AV JARVIS AI</p>

        {sentCode ? (
          <>
            <h1>Check your email</h1>
            <p className="login-hint">
              We sent a 6-digit code to <strong>{sentCode.sentTo}</strong>
            </p>
            <label htmlFor="taniya-code">Login code</label>
            <input
              ref={codeInputRef}
              id="taniya-code"
              className="login-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              autoFocus
              required
              value={code}
              onChange={handleCodeChange}
            />
          </>
        ) : (
          <>
            <h1>Welcome back</h1>
            <p className="login-hint">Log in to talk to Taniya</p>
            {usesEmailCode && (
              <>
                <label htmlFor="taniya-email">Email</label>
                <div className="login-field">
                  <Mail size={18} aria-hidden="true" />
                  <input
                    id="taniya-email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    autoFocus
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </>
            )}
            <label htmlFor="taniya-password">Password</label>
            <div className="login-field">
              <Lock size={18} aria-hidden="true" />
              <input
                id="taniya-password"
                type={isPasswordShown ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Your password"
                autoFocus={!usesEmailCode}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="login-eye"
                aria-label={isPasswordShown ? 'Hide password' : 'Show password'}
                onClick={() => setIsPasswordShown((shown) => !shown)}
              >
                {isPasswordShown ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </>
        )}

        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="login-submit" disabled={isSending}>
          {isSending ? 'Please wait...' : sentCode ? 'Verify' : usesEmailCode ? 'Send code' : 'Log in'}
        </button>

        {sentCode ? (
          <div className="login-links">
            <button type="button" onClick={goBack}>
              <ArrowLeft size={15} aria-hidden="true" /> Back
            </button>
            <button type="button" disabled={secondsLeft > 0 || isSending} onClick={submitPassword}>
              {secondsLeft > 0 ? `New code in ${secondsLeft}s` : 'Send a new code'}
            </button>
          </div>
        ) : (
          <p className="login-note">
            <ShieldCheck size={15} aria-hidden="true" /> Only the owner can log in
          </p>
        )}
      </form>
    </div>
  );
}
