/**
 * Shared browser Web Speech API helper with explicit microphone permission & error handling.
 * Never depends on external Speech-to-Text API keys.
 */
export const isWebSpeechSupported = () =>
  typeof window !== 'undefined' &&
  Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

const ERROR_MESSAGES = {
  'not-allowed':
    'Microphone permission was denied. Please allow microphone access in your browser site settings or type manually.',
  'service-not-allowed':
    'Microphone access is blocked by browser privacy settings. Please enable microphone permission or type manually.',
  'audio-capture':
    'No working microphone device was detected. Connect a microphone or enter your text manually.',
  'no-speech':
    'No clear speech was detected. Please speak closer to your microphone and try again.',
  network:
    'Browser speech recognition could not connect to the speech service. Check your connection or type manually.',
  aborted: 'Voice capture was stopped.',
};

export const startWebSpeechRecognition = async ({
  lang = 'en-IN',
  onStart,
  onResult,
  onError,
  onEnd,
} = {}) => {
  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!SpeechRecognition) {
    onError?.(
      'Web Speech API is unavailable in this browser. Type your input manually or use Chrome/Edge.'
    );
    return null;
  }

  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'microphone' }).catch(() => null);
      if (perm?.state === 'denied') {
        onError?.(ERROR_MESSAGES['not-allowed']);
        return null;
      }
    }
  } catch {
    // Permissions API is optional across browsers
  }

  const recognition = new SpeechRecognition();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  onStart?.();

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (transcript) {
      onResult?.(transcript);
    } else {
      onError?.(ERROR_MESSAGES['no-speech']);
    }
  };

  recognition.onerror = (event) => {
    const code = event?.error || 'unknown';
    onError?.(ERROR_MESSAGES[code] || `Speech recognition failed (${code}). Please type manually.`);
    onEnd?.();
  };

  recognition.onend = () => {
    onEnd?.();
  };

  try {
    recognition.start();
  } catch (err) {
    onError?.(err?.message || 'Unable to start browser microphone capture.');
    onEnd?.();
    return null;
  }

  return recognition;
};
