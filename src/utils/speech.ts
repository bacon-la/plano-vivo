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

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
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
  rate = 0.96
): void {
  if (!isSpeechSupported() || !text.trim()) return;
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
