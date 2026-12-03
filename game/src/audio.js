// All sound is synthesised with WebAudio: an engine hum that follows the
// player's speed, a countdown beep, a finish chime and a skid hiss. No audio
// files, no network. Mute with M; audio starts on the first user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // Engine: a sawtooth through a low-pass, pitch follows speed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Skid: looped white noise through a band-pass.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(band).connect(skidGain).connect(ctx.destination);
      skidSource.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.02);
  }

  return {
    ensure,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    countdown(final) {
      ensure();
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.12);
    },
    finish() {
      ensure();
      beep(523, 0, 0.18, 0.12);
      beep(659, 0.14, 0.18, 0.12);
      beep(784, 0.28, 0.4, 0.14);
    },
    // Called every frame with the player's speed (0..~500) and drift amount.
    update(speed, drift, racing) {
      if (!ctx || muted) return;
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime;
      const target = racing ? 0.045 + (speed / 500) * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + (speed / 500) * 165, t, 0.08);
      skidGain.gain.setTargetAtTime(drift > 0.4 && speed > 150 ? 0.06 : 0, t, 0.05);
    },
  };
}
