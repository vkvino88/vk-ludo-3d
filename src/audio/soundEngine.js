// VK Ludo — 100% Offline Web Audio API Synthesizer & Voice Prank Recorder (RAM Blob)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voiceBlobs = new Map(); // playerIdx -> { url, blob, audioBuffer }
    this.mediaRecorder = null;
    this.activeStream = null;
    this.lastRecordedBlob = null;
    this.lastRecordedUrl = null;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  tone(freq, dur, type = 'sine', vol = 0.14, delay = 0, freqEnd = null) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noiseBurst(dur = 0.06, vol = 0.08, delay = 0, filterFreq = 1600) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const size = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playDiceRoll() {
    // Ivory resin bounce rattle ticks
    const bounces = [0, 0.09, 0.17, 0.25, 0.34, 0.44, 0.56];
    bounces.forEach((t, i) => {
      const f = 520 + (i % 3) * 140 + Math.random() * 80;
      this.tone(f, 0.055, 'triangle', 0.10 - i * 0.01, t, f * 0.55);
      this.noiseBurst(0.04, 0.06 - i * 0.006, t, 2200 - i * 160);
    });
    this.tone(240, 0.10, 'sine', 0.14, 0.72, 110);
  }

  playD20Spin() {
    // Translucent emerald crystal icosahedron chime spin
    const notes = [523, 659, 784, 987, 1175, 1318, 1568, 1318, 1046];
    notes.forEach((n, i) => {
      this.tone(n, 0.22, 'sine', 0.09, i * 0.075, n * 1.03);
      this.tone(n * 1.5, 0.12, 'triangle', 0.035, i * 0.075 + 0.02);
    });
  }

  playD20Lock() {
    this.tone(440, 0.45, 'triangle', 0.14, 0, 440);
    this.tone(659.25, 0.45, 'sine', 0.12, 0.05, 659.25);
    this.tone(880, 0.65, 'sine', 0.13, 0.1, 880);
  }

  playHop(stepIdx = 1) {
    const base = 310 + Math.min(stepIdx, 10) * 42;
    this.tone(base, 0.09, 'sine', 0.12, 0, base * 1.55);
    this.tone(base * 1.5, 0.06, 'triangle', 0.04, 0.04);
  }

  playUnlock() {
    [440, 554, 659, 880].forEach((n, i) => this.tone(n, 0.2, 'triangle', 0.12, i * 0.06));
  }

  playCaptureRewind() {
    // Impact flash + 0.8s smooth reverse parabolic rewind sweep
    this.noiseBurst(0.14, 0.22, 0, 800);
    this.tone(180, 0.16, 'sawtooth', 0.14, 0, 62);
    // Rewind zip rising then oscillating down like tape reverse
    this.tone(1100, 0.34, 'sawtooth', 0.06, 0.12, 320);
    this.tone(360, 0.36, 'triangle', 0.08, 0.42, 920);
  }

  playShield() {
    this.tone(280, 0.38, 'sine', 0.12, 0, 560);
    this.tone(560, 0.42, 'triangle', 0.08, 0.08, 840);
  }

  playFreeze() {
    [1400, 1780, 2150, 1620].forEach((n, i) => this.tone(n, 0.18, 'triangle', 0.08, i * 0.04, n * 0.85));
    this.noiseBurst(0.16, 0.08, 0, 4200);
  }

  playLaser() {
    this.tone(1600, 0.24, 'sawtooth', 0.12, 0, 190);
    this.noiseBurst(0.12, 0.12, 0.08, 1200);
  }

  playTeleport() {
    this.tone(240, 0.26, 'sine', 0.11, 0, 1240);
    this.tone(920, 0.22, 'triangle', 0.07, 0.14, 340);
  }

  playSafeStar() {
    this.tone(784, 0.16, 'sine', 0.08, 0);
    this.tone(1046.5, 0.28, 'sine', 0.09, 0.07);
  }

  playClick() {
    this.tone(680, 0.04, 'triangle', 0.06, 0, 480);
  }

  playVictory() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, i) => {
      this.tone(n, 0.55, 'triangle', 0.12, i * 0.09);
      this.tone(n * 0.5, 0.65, 'sine', 0.08, i * 0.09);
    });
  }

  // Fallback comic "Out-raa!" prank hop sound when no mic clip exists
  playPrankFallbackHop(stepIdx = 1) {
    const p = 390 + (stepIdx % 3) * 95;
    this.tone(p, 0.09, 'sawtooth', 0.09, 0, p * 1.45);
    this.tone(p * 1.25, 0.09, 'square', 0.04, 0.07, p * 0.68);
  }

  async startRecording() {
    this.lastRecordedBlob = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Microphone unavailable in this environment. You can still lock a synthesized Voice Prank!');
    }
    this.activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    this.mediaRecorder = new MediaRecorder(this.activeStream);
    return new Promise((resolve) => {
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      this.mediaRecorder.onstop = () => {
        const mime = this.mediaRecorder?.mimeType || 'audio/webm';
        this.lastRecordedBlob = new Blob(chunks, { type: mime });
        if (this.lastRecordedUrl) URL.revokeObjectURL(this.lastRecordedUrl);
        this.lastRecordedUrl = URL.createObjectURL(this.lastRecordedBlob);
        if (this.activeStream) {
          this.activeStream.getTracks().forEach(t => t.stop());
          this.activeStream = null;
        }
        resolve(this.lastRecordedUrl);
      };
      this.mediaRecorder.start();
      resolve('RECORDING');
    });
  }

  stopRecording() {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve(this.lastRecordedUrl);
        return;
      }
      const origStop = this.mediaRecorder.onstop;
      this.mediaRecorder.onstop = (e) => {
        if (origStop) origStop(e);
        setTimeout(() => resolve(this.lastRecordedUrl), 60);
      };
      this.mediaRecorder.stop();
    });
  }

  assignPrankClip(targetPlayerIdx, label = 'Out-raa!') {
    const entry = {
      url: this.lastRecordedUrl,
      blob: this.lastRecordedBlob,
      label
    };
    this.voiceBlobs.set(targetPlayerIdx, entry);
    return entry;
  }

  playPrankHop(targetPlayerIdx, stepIdx = 1) {
    if (this.muted) return;
    const entry = this.voiceBlobs.get(targetPlayerIdx);
    if (entry && entry.url) {
      try {
        const audio = new Audio(entry.url);
        audio.volume = 0.85;
        audio.playbackRate = 0.96 + (stepIdx % 3) * 0.08;
        audio.play().catch(() => this.playPrankFallbackHop(stepIdx));
        // Stop cleanly per tile hop if longer than 0.9s
        setTimeout(() => { try { audio.pause(); } catch {} }, 880);
        return;
      } catch {
        // Fallback below
      }
    }
    this.playPrankFallbackHop(stepIdx);
  }
}

export const soundEngine = new SoundEngine();
