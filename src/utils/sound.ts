let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCorrectSound(streak = 1): void {
  const boost = Math.min(streak - 1, 6) * 28;
  playTone(523.25 + boost, 0.14, 'triangle', 0.11, 0);
  playTone(659.25 + boost, 0.19, 'sine', 0.12, 0.065);
}

export function playWrongSound(): void {
  playTone(196, 0.14, 'sawtooth', 0.06, 0);
  playTone(155.56, 0.2, 'triangle', 0.07, 0.08);
}

export function playTapSound(): void {
  playTone(440, 0.07, 'sine', 0.06, 0);
}

export function playCompleteSound(): void {
  playTone(523.25, 0.14, 'triangle', 0.1, 0);
  playTone(659.25, 0.14, 'triangle', 0.1, 0.09);
  playTone(783.99, 0.24, 'sine', 0.12, 0.18);
}
