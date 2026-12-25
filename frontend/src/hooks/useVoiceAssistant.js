import { useCallback, useEffect, useRef, useState } from 'react';

// 0.05 seconds of silence
const SILENT_CLIP =
  `data:audio/wav;base64,${btoa(
    'RIFF\xb4\x01\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x40\x1f\0\0\x01\0\x08\0data\x90\x01\0\0' + '\x80'.repeat(400)
  )}`;

const isAndroid = /android/i.test(navigator.userAgent);

// Only the first few sentences are read out; the full reply stays in the chat
function limitSpeech(text, maxSentences = 3) {
  const parts = text.match(/[^.!?।]+[.!?।]+/g);
  if (!parts || parts.length <= maxSentences) return text;
  return parts.slice(0, maxSentences).join(' ').trim();
}

// Plain Hinglish text for each speech recognition error, shown in the chat
export function describeVoiceError(code) {
  switch (code) {
    case 'aborted':
      return null; // we stop it ourselves, not an error
    case 'no-speech':
      return 'Mic ko awaaz nahi mili. Mic ke paas saaf awaaz me boliye, ya Windows me sahi mic chuniye.';
    case 'audio-capture':
      return 'Mic device nahi mila. Windows Sound settings me input mic check kijiye.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mic ki permission nahi hai. Address bar me mic ko Allow kijiye.';
    case 'network':
      return 'Speech service se connect nahi ho paya. Internet check kijiye.';
    default:
      return `Mic me error aaya: ${code || 'unknown'}`;
  }
}

export function useVoiceAssistant({ onFinalTranscript, onVoiceError, lang = 'en-IN' }) {
  const [isListening, setIsListening] = useState(false);
  const [isHandsFree, setIsHandsFree] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isVoiceBlocked, setIsVoiceBlocked] = useState(false);
  const audioRef = useRef(null);
  const recognitionRef = useRef(null);
  const handsFreeRef = useRef(false);
  const heardRef = useRef(false); // one message per tap on the mic
  const isReplyingRef = useRef(false); // from asking for the voice until it has finished

  handsFreeRef.current = isHandsFree;

  // Kept in a ref so the speech setup does not restart when this callback changes
  const errorRef = useRef(onVoiceError);
  errorRef.current = onVoiceError;

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = !isAndroid; // Android can repeat a sentence in continuous mode
    recognition.interimResults = false;
    recognition.lang = lang;

    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1];
      const transcript = lastResult?.[0]?.transcript?.trim();
      if (!transcript) return;

      if (handsFreeRef.current) {
        // Otherwise Taniya would hear and answer herself
        if (!isReplyingRef.current) onFinalTranscript?.(transcript);
      } else if (!heardRef.current) {
        heardRef.current = true;
        onFinalTranscript?.(transcript);
        recognition.stop();
      }
    };

    recognition.onerror = (event) => {
      if (!handsFreeRef.current) {
        setIsListening(false);
      }
      const message = describeVoiceError(event?.error);
      if (message) errorRef.current?.(message);
    };

    recognition.onend = () => {
      if (handsFreeRef.current && !isReplyingRef.current) {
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

  // iPhones only let a player speak later if it was started during a tap, so this one player is kept for good
  const unlockAudio = useCallback(() => {
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    audio.onplay = null;
    audio.onended = null;
    audio.src = SILENT_CLIP;
    audio.play().catch(() => {});
    if (window.speechSynthesis) {
      const silence = new SpeechSynthesisUtterance(' '); // same rule for the backup voice
      silence.volume = 0;
      window.speechSynthesis.speak(silence);
    }
    setIsVoiceBlocked(false);
  }, []);

  const startListening = useCallback(() => {
    if (!recognitionRef.current || isListening) return;
    unlockAudio();
    window.speechSynthesis?.cancel();
    setIsSpeaking(false);
    heardRef.current = false;
    isReplyingRef.current = false;
    setIsListening(true);
    try {
      recognitionRef.current.start();
    } catch {
      // Ignore if already started
    }
  }, [isListening, unlockAudio]);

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
      unlockAudio();
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const unlock = new SpeechSynthesisUtterance('Jarvis online');
        unlock.lang = lang;
        unlock.volume = 0.8;
        window.speechSynthesis.speak(unlock);
      }
      startListening();
    }
  }, [lang, startListening, stopListening, unlockAudio]);

  const finishReply = useCallback(() => {
    setIsSpeaking(false);
    isReplyingRef.current = false;
    if (!handsFreeRef.current || !recognitionRef.current) return;
    try {
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      // Already running
    }
  }, []);

  const speak = useCallback(async (text) => {
    if (!text) return;
    isReplyingRef.current = true;
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    setIsVoiceBlocked(false);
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
        body: JSON.stringify({ text: limitSpeech(cleanText) }),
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
        audio.onplay = () => setIsSpeaking(true);
        audio.onended = finishReply;
        try {
          await audio.play();
        } catch (error) {
          if (error.name !== 'NotAllowedError') throw error;
          setIsVoiceBlocked(true); // the ready reply waits for a tap
        }
        return;
      }
    } catch {
      // Fallback to browser speechSynthesis
    }

    if (!window.speechSynthesis) {
      finishReply();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(limitSpeech(cleanText));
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
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = finishReply;
    utterance.onerror = finishReply;
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 60);
  }, [lang, finishReply]);

  const playBlockedVoice = useCallback(() => {
    setIsVoiceBlocked(false);
    audioRef.current?.play().catch(finishReply);
  }, [finishReply]);

  const stopSpeaking = useCallback(() => {
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    finishReply();
  }, [finishReply]);

  return {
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
  };
}
