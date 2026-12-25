import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, Send, Volume2 } from 'lucide-react';
import { getChatHistory, sendChatMessage } from '../services/api.js';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.js';

function getOrCreateSessionId() {
  let id = localStorage.getItem('jarvis_session_id');
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem('jarvis_session_id', id);
  }
  return id;
}

export default function ChatPanel({
  active = true,
  onSpeakingChange,
  onUserText,
  handsFreeSignal = 0,
  onHandsFreeChange,
  personality = 'friendly',
}) {
  const [sessionId] = useState(getOrCreateSessionId);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const bottomRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cameraOnRef = useRef(false);
  cameraOnRef.current = isCameraOn;
  const personalityRef = useRef(personality);
  personalityRef.current = personality;

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !cameraOnRef.current || video.readyState < 2) return null;
    // Capture at the camera's own size, capped to 960px on the long edge, so Taniya
    // can read smaller text and details, while the image stays light to send.
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const MAX = 960;
    const scale = Math.min(1, MAX / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  }, []);

  const toggleCamera = useCallback(async () => {
    if (isCameraOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setIsCameraOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setIsCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: Date.now(), role: 'ai', text: 'Camera permission denied or unavailable.' },
      ]);
    }
  }, [isCameraOn]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const sendMessageText = useCallback(async (text, shouldSpeak = false, speakFn) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onUserText?.(trimmed);

    const userMsg = { id: Date.now(), role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const needsVision =
        /dekh|dikha|kapde|shirt|face|chehra|camera|look|see|wearing|pehna|kaisa|photo|image|hath|haath|hand|hold|pakda|kya hai|what is|ye kya|color|rang|padh|read|likha|text|number|count|gin|kitne|scan|identify|pehchan|screen me/i.test(
          trimmed
        );
      const imageBase64 = needsVision ? captureFrame() : null;
      const data = await sendChatMessage({
        message: trimmed,
        sessionId,
        imageBase64,
        personality: personalityRef.current,
      });
      if (data.openUrl) {
        window.open(data.openUrl, '_blank', 'noopener,noreferrer');
      }
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'ai', text: data.reply, openUrl: data.openUrl },
      ]);
      if (shouldSpeak && speakFn) {
        speakFn(data.reply);
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'ai',
          text: `Error: ${error.message}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const speakRef = useRef(null);

  const handleVoiceResult = useCallback(
    (transcript) => {
      sendMessageText(transcript, true, speakRef.current);
    },
    [sendMessageText]
  );

  // Mic problems show up as a message in the chat, not silently
  const handleVoiceError = useCallback((message) => {
    setMessages((prev) => [...prev, { id: Date.now(), role: 'ai', text: message }]);
  }, []);

  const {
    isListening,
    isHandsFree,
    isSpeaking,
    isVoiceBlocked,
    playBlockedVoice,
    startListening,
    stopListening,
    toggleHandsFree,
    speak,
    stopSpeaking,
  } = useVoiceAssistant({ onFinalTranscript: handleVoiceResult, onVoiceError: handleVoiceError });

  speakRef.current = speak;

  useEffect(() => {
    onSpeakingChange?.(isSpeaking);
  }, [isSpeaking, onSpeakingChange]);

  // Power off: stop the mic (including hands-free), the voice and the camera
  useEffect(() => {
    if (active) return;
    if (isHandsFree) toggleHandsFree();
    stopListening();
    stopSpeaking();
    if (isCameraOn) toggleCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    onHandsFreeChange?.(isHandsFree);
  }, [isHandsFree, onHandsFreeChange]);

  const firstSignalRef = useRef(true);
  useEffect(() => {
    if (firstSignalRef.current) {
      firstSignalRef.current = false;
      return;
    }
    if (!isHandsFree && !isCameraOn) {
      toggleCamera();
    }
    toggleHandsFree();
  }, [handsFreeSignal]);

  useEffect(() => {
    getChatHistory(sessionId)
      .then((data) => {
        if (Array.isArray(data.messages)) {
          setMessages(
            data.messages.map((m, idx) => ({
              id: m._id || idx,
              role: m.role === 'assistant' ? 'ai' : 'user',
              text: m.content,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isLoading, isCameraOn, isVoiceBlocked]);

  function handleSend(e) {
    e.preventDefault();
    if (!active || !input.trim() || isLoading) return;
    const text = input;
    setInput('');
    sendMessageText(text, false);
  }

  return (
    <section className="hud-panel chat-panel">
      <div className="panel-header">
        <span>Live Conversation</span>
        <span>
          {isListening
            ? 'LISTENING...'
            : isSpeaking
            ? 'SPEAKING...'
            : isLoading
            ? 'THINKING...'
            : 'READY'}
        </span>
      </div>

      {isCameraOn && (
        <div className="camera-strip">
          <video ref={videoRef} autoPlay playsInline muted />
          <div>
            <strong>Camera is on</strong>
            <p>Ask &quot;ye kya hai?&quot; and Taniya will look.</p>
          </div>
        </div>
      )}

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-welcome">
            <h3>SYSTEM READY</h3>
            <p>
              Connected to AV JARVIS AI Brain. Type a message or click the Mic
              button to speak.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`chat-bubble ${msg.role}`}>
              <div>{msg.text}</div>
              {msg.openUrl && (
                <a
                  href={msg.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-block',
                    marginTop: '8px',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: 'rgba(56, 189, 248, 0.2)',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    color: '#7dd3fc',
                    fontSize: '0.75rem',
                    textDecoration: 'none',
                  }}
                >
                  Open Link ↗
                </a>
              )}
            </div>
          ))
        )}
        {isLoading && (
          <div className="chat-bubble ai">Processing your request...</div>
        )}
        <div ref={bottomRef} />
      </div>

      {isVoiceBlocked && (
        <button type="button" className="voice-tap" onClick={playBlockedVoice}>
          <Volume2 size={16} aria-hidden="true" /> Tap to hear Taniya
        </button>
      )}

      <form className="chat-input-bar" onSubmit={handleSend}>
        <input
          type="text"
          placeholder="Message..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading || !active}
        />
        {isSpeaking && (
          <button
            type="button"
            className="icon-btn"
            title="Stop speaking"
            onClick={stopSpeaking}
          >
            <Volume2 size={15} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          title={isCameraOn ? 'Turn off camera' : 'Turn on Jarvis Vision'}
          disabled={!active}
          onClick={toggleCamera}
          style={
            isCameraOn
              ? { borderColor: '#10b981', color: '#6ee7b7' }
              : undefined
          }
        >
          {isCameraOn ? <CameraOff size={15} /> : <Camera size={15} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          title={isListening ? 'Stop listening' : 'Speak to Jarvis'}
          disabled={!active}
          onClick={isListening ? stopListening : startListening}
          style={
            isListening
              ? { borderColor: '#f43f5e', color: '#f43f5e' }
              : undefined
          }
        >
          {isListening ? <MicOff size={15} /> : <Mic size={15} />}
        </button>
        <button type="submit" className="icon-btn" title="Send" disabled={isLoading || !active}>
          <Send size={15} />
        </button>
      </form>
    </section>
  );
}
