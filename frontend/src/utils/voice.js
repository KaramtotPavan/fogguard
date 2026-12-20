/**
 * Hands-free Web Speech API helpers (spoken alerts + optional voice command trigger).
 */

const spokenCooldown = new Map();

export function speakAlert(message, { key = message, cooldownMs = 8000, enabled = true } = {}) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const now = Date.now();
  const lastSpoken = spokenCooldown.get(key) || 0;
  if (now - lastSpoken < cooldownMs) {
    return false;
  }
  spokenCooldown.set(key, now);

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.lang = 'en-IN';
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function isVoiceCommandSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listenOnceForCommand(onCommand, onError) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    onError?.('Voice recognition is not supported in this browser.');
    return null;
  }
  const rec = new Recognition();
  rec.lang = 'en-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.toLowerCase() || '';
    onCommand(transcript);
  };
  rec.onerror = (err) => {
    onError?.(err.error || 'Voice recognition failed');
  };
  rec.start();
  return rec;
}
