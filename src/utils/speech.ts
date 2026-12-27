import { REGION_META, type RegionCode } from '../data/blueprints';

let cachedVoices: SpeechSynthesisVoice[] = [];

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    cachedVoices = voices;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    loadVoices();
  });
}

function pickVoiceForLangs(
  preferredLangs: string[],
  fallbackLang: string
): { voice: SpeechSynthesisVoice | null; lang: string } {
  const voices = loadVoices();

  for (const lang of preferredLangs) {
    const exact = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    if (exact) return { voice: exact, lang: exact.lang };
  }

  for (const lang of preferredLangs) {
    const prefix = lang.split('-')[0].toLowerCase();
    const partial = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (partial) return { voice: partial, lang: partial.lang };
  }

  return { voice: null, lang: preferredLangs[0] || fallbackLang };
}

let activeSpeechSession = 0;
let bilingualPauseTimer: number | null = null;

function clearPendingBilingualTimer(): void {
  if (bilingualPauseTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(bilingualPauseTimer);
    bilingualPauseTimer = null;
  }
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  activeSpeechSession += 1;
  clearPendingBilingualTimer();
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors on restricted platforms
  }
}

function speakWithLangs(
  text: string,
  preferredLangs: string[],
  fallbackLang: string,
  rate = 0.96,
  onEnd?: () => void
): void {
  if (!isSpeechSupported() || !text.trim()) return;
  activeSpeechSession += 1;
  const sessionId = activeSpeechSession;
  clearPendingBilingualTimer();
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const { voice, lang } = pickVoiceForLangs(preferredLangs, fallbackLang);
    if (voice) {
      utterance.voice = voice;
    }
    utterance.lang = lang;
    utterance.rate = rate;
    utterance.pitch = 1.0;
    if (onEnd) {
      utterance.onend = () => {
        if (sessionId === activeSpeechSession) {
          onEnd();
        }
      };
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op when browser blocks speech before user interaction
  }
}

export function speakSpanish(text: string, region: RegionCode, rate = 0.96): void {
  speakWithLangs(text, REGION_META[region].speechLangs, 'es-MX', rate);
}

export function speakEnglish(text: string, rate = 0.96): void {
  speakWithLangs(text, ['en-US', 'en-CA', 'en-GB', 'en'], 'en-US', rate);
}

/**
 * Speaks the English term (en-US), waits briefly, then speaks the Spanish term (es-MX / region).
 * Calling stopSpeaking() or starting any other speech cancels the queued Spanish utterance cleanly.
 */
export function speakBilingualPair(
  englishText: string,
  spanishText: string,
  region: RegionCode,
  rate = 0.96
): void {
  const en = englishText.trim();
  const es = spanishText.trim();
  if (!en && !es) return;
  if (!en) {
    speakSpanish(es, region, rate);
    return;
  }
  if (!es) {
    speakEnglish(en, rate);
    return;
  }

  speakWithLangs(en, ['en-US', 'en-CA', 'en-GB', 'en'], 'en-US', rate, () => {
    const sessionAtEnd = activeSpeechSession;
    bilingualPauseTimer = window.setTimeout(() => {
      bilingualPauseTimer = null;
      if (sessionAtEnd !== activeSpeechSession) return;
      speakWithLangs(es, REGION_META[region].speechLangs, 'es-MX', rate);
    }, 260);
  });
}
