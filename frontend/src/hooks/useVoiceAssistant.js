import { useCallback, useEffect, useRef, useState } from 'react';

export function useVoiceAssistant({ onFinalTranscript, lang = 'en-IN' }) {
  const [isListening, setIsListening] = useState(false);
  const [isHandsFree, setIsHandsFree] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef(null);
  const handsFreeRef = useRef(false);
  const speakingRef = useRef(false);

  handsFreeRef.current = isHandsFree;
  speakingRef.current = isSpeaking;

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = lang;

    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1];
      const transcript = lastResult?.[0]?.transcript?.trim();
      if (!transcript) return;

      if (handsFreeRef.current) {
        onFinalTranscript?.(transcript);
      } else {
        onFinalTranscript?.(transcript);
        recognition.stop();
      }
    };

    recognition.onerror = () => {
      if (!handsFreeRef.current) {
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      if (handsFreeRef.current && !speakingRef.current) {
        try {
          recognition.start();
        } catch {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.abort();
    };
  }, [lang, onFinalTranscript]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current || isListening) return;
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    audioRef.current.src =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    audioRef.current.play().catch(() => {});

    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
    setIsListening(true);
    try {
      recognitionRef.current.start();
    } catch {
      // Ignore if already started
    }
  }, [isListening]);

  const stopListening = useCallback(() => {
    setIsHandsFree(false);
    handsFreeRef.current = false;
    if (!recognitionRef.current) return;
    recognitionRef.current.stop();
    setIsListening(false);
  }, []);

  const toggleHandsFree = useCallback(() => {
    if (handsFreeRef.current) {
      stopListening();
    } else {
      setIsHandsFree(true);
      handsFreeRef.current = true;
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      // Unlock mobile Safari/Chrome audio on user tap
      audioRef.current.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      audioRef.current.play().catch(() => {});

      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const unlock = new SpeechSynthesisUtterance('Jarvis online');
        unlock.lang = lang;
        unlock.volume = 0.8;
        window.speechSynthesis.speak(unlock);
      }
      startListening();
    }
  }, [lang, startListening, stopListening]);

  const audioRef = useRef(null);

  const speak = useCallback(async (text) => {
    if (!text) return;
    window.speechSynthesis?.cancel();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (recognitionRef.current && handsFreeRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    const cleanText = text
      .replace(/\p{Extended_Pictographic}/gu, '')
      .replace(/[*_`#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText }),
      });

      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const dataUrl = `data:audio/mpeg;base64,${btoa(binary)}`;
        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;
        audio.src = dataUrl;
        audio.load();
        audio.onplay = () => {
          setIsSpeaking(true);
          speakingRef.current = true;
        };
        audio.onended = () => {
          setIsSpeaking(false);
          speakingRef.current = false;
          if (handsFreeRef.current && recognitionRef.current) {
            try {
              recognitionRef.current.start();
              setIsListening(true);
            } catch {
              // Already running
            }
          }
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback to browser speechSynthesis
    }

    if (!window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const femaleVoice =
      voices.find((v) => /lekha|veena|raveena|heera|neerja|swara/i.test(v.name)) ||
      voices.find((v) =>
        /samantha|zira|victoria|karen|moira|tessa|female|google uk english female/i.test(
          v.name
        )
      );
    if (femaleVoice) {
      utterance.voice = femaleVoice;
      utterance.lang = femaleVoice.lang;
    } else {
      utterance.lang = lang;
    }
    utterance.rate = 1.0;
    utterance.pitch = 1.22;
    utterance.onstart = () => {
      setIsSpeaking(true);
      speakingRef.current = true;
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      speakingRef.current = false;
      if (handsFreeRef.current && recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsListening(true);
        } catch {
          // Already running
        }
      }
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      speakingRef.current = false;
    };
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 60);
  }, [lang]);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
    speakingRef.current = false;
  }, []);

  return {
    isListening,
    isHandsFree,
    isSpeaking,
    startListening,
    stopListening,
    toggleHandsFree,
    speak,
    stopSpeaking,
  };
}
