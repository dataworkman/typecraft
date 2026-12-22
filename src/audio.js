export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function unlock() {
    try {
      ensureContext();
    } catch {
      /* Audio is optional. */
    }
  }

  function play(freq = 680, duration = 0.09, type = 'sine') {
    if (!enabled) return;
    try {
      const audio = ensureContext();
      if (!audio) return;
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const safeFreq = Number.isFinite(freq) ? Math.max(40, freq) : 680;
      const safeDuration = Number.isFinite(duration) ? Math.min(1.5, Math.max(0.03, duration)) : 0.09;
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(120, safeFreq * 0.73), now + safeDuration);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + safeDuration);
      osc.connect(gain).connect(audio.destination);
      osc.start(now);
      osc.stop(now + safeDuration);
    } catch {
      /* Audio is an optional flourish; gameplay never depends on it. */
    }
  }

  return {
    play,
    unlock,
    setEnabled(value) {
      enabled = Boolean(value);
    },
    isEnabled() {
      return enabled;
    },
  };
}
