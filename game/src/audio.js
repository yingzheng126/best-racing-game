// Synthesised sound only — no audio files. A sawtooth engine whose pitch
// follows the player's speed, filtered noise for skids, and short beeps and
// chimes for the countdown, laps and the finish. Silent until the first
// gesture, and M toggles it.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      return false;
    }
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(context.destination);
    engineOsc.start();

    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1100;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter).connect(skidGain).connect(context.destination);
    skidSource.start();
    return true;
  }

  function beep(frequency, seconds, when, volume) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.05);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Engine and skid follow the player's car each frame. */
    update(speed, topSpeed, drifting, offTrack, racing) {
      if (!context || muted) return;
      const rev = 0.35 + (speed / topSpeed) * 0.9;
      engineOsc.frequency.setTargetAtTime(55 + rev * 165, context.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.045 + rev * 0.03 : 0, context.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting || offTrack ? 0.05 : 0, context.currentTime, 0.05);
    },
    countdown(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 0.16);
    },
    lap() {
      beep(660, 0.12, 0, 0.14);
      beep(880, 0.2, 0.12, 0.14);
    },
    finish() {
      [523, 659, 784, 1047].forEach((frequency, index) => beep(frequency, 0.35, index * 0.14, 0.16));
    },
    bump() {
      beep(140, 0.1, 0, 0.12);
    },
  };
}
