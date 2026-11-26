/* RH Wrapped 2026 • original procedural soundtrack, no samples or network. */
(function (global) {
  'use strict';

  const DURATION = 300;
  const BPM = 120;
  const STEP = 60 / BPM / 4;
  const CHORD_SECONDS = 8;
  const CHORDS = [
    { root: 36, notes: [48, 55, 58, 62], melody: [72, 75, 79, 82, 84, 79, 75, 70] },
    { root: 32, notes: [44, 51, 55, 60], melody: [72, 75, 79, 84, 87, 84, 79, 75] },
    { root: 29, notes: [41, 48, 51, 55], melody: [72, 77, 79, 84, 87, 84, 79, 77] },
    { root: 34, notes: [46, 53, 56, 60], melody: [70, 74, 77, 82, 86, 82, 77, 74] }
  ];
  const BOUNDARIES = [20, 55, 145, 190, 235, 240, 280, 300];
  const midi = (note) => 440 * Math.pow(2, (note - 69) / 12);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const finiteTime = (value) => clamp(Number.isFinite(Number(value)) ? Number(value) : 0, 0, DURATION);

  function random(seed) {
    let value = seed >>> 0;
    return () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function sectionAt(time) {
    if (time < 20) return 'opening';
    if (time < 55) return 'stars';
    if (time < 145) return 'hits';
    if (time < 190) return 'feats';
    if (time < 235) return 'memories';
    if (time < 240) return 'rewind';
    if (time < 280) return 'backstage';
    return 'finale';
  }

  class WrappedAudio {
    constructor() {
      this.duration = DURATION;
      this.bpm = BPM;
      this.ctx = null;
      this.initialized = false;
      this.available = Boolean(global.AudioContext || global.webkitAudioContext);
      this.playing = false;
      this.muted = false;
      this.position = 0;
      this.anchor = 0;
      this.timer = null;
      this.transport = null;
      this.voices = new Set();
      this.lastError = null;
      this._initPromise = null;
      this._analysis = new Float32Array(256);
    }

    async init() {
      if (this.ctx) {
        try { await this.ctx.resume(); } catch (error) { this.lastError = String(error.message || error); }
        return this.ctx.state === 'running';
      }
      if (this._initPromise) return this._initPromise;
      this._initPromise = this._initialize();
      return this._initPromise;
    }

    async _initialize() {
      const Context = global.AudioContext || global.webkitAudioContext;
      if (!Context) {
        this.available = false;
        this.initialized = true;
        this.lastError = 'Web Audio indisponível; a apresentação pode seguir silenciosamente.';
        return false;
      }
      try {
        this.ctx = new Context({ latencyHint: 'interactive' });
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 22;
        this.compressor.ratio.value = 3.5;
        this.compressor.attack.value = 0.008;
        this.compressor.release.value = 0.2;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this._analysis = new Float32Array(this.analyser.fftSize);
        this.compressor.connect(this.master);
        this.master.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.noise = this._noiseBuffer();
        this.impulse = this._impulseBuffer();
        this.initialized = true;
        await this.ctx.resume();
        return this.ctx.state === 'running';
      } catch (error) {
        this.lastError = String(error.message || error);
        this.available = false;
        this.initialized = true;
        if (this.ctx) { try { await this.ctx.close(); } catch (_) { /* best effort */ } }
        this.ctx = null;
        return false;
      }
    }

    _clock() { return this.ctx ? this.ctx.currentTime : global.performance.now() / 1000; }

    play(timeSeconds = this.position) {
      const target = finiteTime(timeSeconds);
      this._stopTransport();
      this.position = target;
      if (target >= DURATION) { this.playing = false; return false; }
      this.playing = true;
      this.anchor = this._clock() + (this.ctx ? 0.035 : 0);
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch((error) => { this.lastError = String(error.message || error); });
      this.transport = this._createTransport(target);
      this.nextStep = Math.ceil((target - 0.000001) / STEP);
      this._restoreSustains(target);
      this._schedule();
      this.timer = global.setInterval(() => this._schedule(), 80);
      return true;
    }

    pause() {
      this.position = this.getTime();
      this.playing = false;
      this._stopTransport();
      return this.position;
    }

    seek(timeSeconds, playing = this.playing) {
      const target = finiteTime(timeSeconds);
      this.playing = false;
      this._stopTransport();
      this.position = target;
      if (playing && target < DURATION) this.play(target);
      return target;
    }

    getTime() {
      if (!this.playing) return this.position;
      return finiteTime(this.position + Math.max(0, this._clock() - this.anchor));
    }

    setMuted(value) {
      this.muted = Boolean(value);
      if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.015);
      return this.muted;
    }

    sample(timeSeconds = this.getTime()) {
      const time = finiteTime(timeSeconds);
      const beat = time * BPM / 60;
      const section = sectionAt(time);
      const energy = section === 'rewind' ? 0.08 : section === 'memories' ? 0.38 : section === 'opening' ? clamp(time / 20, 0.08, 0.9) : section === 'finale' ? clamp((time - 280) / 12 + 0.5, 0.5, 1) : 0.72;
      return { bpm: BPM, beat, beatIndex: Math.floor(beat), beatPhase: beat % 1, bar: Math.floor(beat / 4), section, energy };
    }

    getDiagnostics() {
      let rms = 0;
      if (this.analyser && this.ctx) {
        this.analyser.getFloatTimeDomainData(this._analysis);
        for (let index = 0; index < this._analysis.length; index++) rms += this._analysis[index] * this._analysis[index];
        rms = Math.sqrt(rms / this._analysis.length);
      }
      return {
        state: this.ctx ? this.ctx.state : this.available ? 'uninitialized' : 'unsupported',
        available: this.available,
        initialized: this.initialized,
        playing: this.playing,
        muted: this.muted,
        time: this.getTime(),
        bpm: BPM,
        rms,
        activeVoices: this.voices.size,
        error: this.lastError
      };
    }

    _noiseBuffer() {
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const rng = random(20261130);
      let brown = 0;
      for (let index = 0; index < data.length; index++) {
        const white = rng() * 2 - 1;
        brown = (brown + 0.025 * white) / 1.025;
        data[index] = white * 0.7 + brown * 0.3;
      }
      return buffer;
    }

    _impulseBuffer() {
      const length = Math.floor(this.ctx.sampleRate * 2.65);
      const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
      const rng = random(2026);
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        let smooth = 0;
        for (let index = 0; index < length; index++) {
          smooth = smooth * 0.45 + (rng() * 2 - 1) * 0.55;
          data[index] = smooth * Math.pow(1 - index / length, 3) * 0.6;
        }
      }
      return buffer;
    }

    _createTransport(time) {
      const ctx = this.ctx;
      const nodes = [];
      const make = (method) => { const node = ctx[method](); nodes.push(node); return node; };
      const output = make('createGain');
      const music = make('createGain');
      const dry = make('createGain');
      const space = make('createGain');
      const echo = make('createGain');
      const convolver = make('createConvolver');
      const wet = make('createGain');
      const delay = make('createDelay');
      const feedback = make('createGain');
      const delayFilter = make('createBiquadFilter');
      const delayWet = make('createGain');
      dry.gain.value = 0.88;
      wet.gain.value = 0.22;
      delayWet.gain.value = 0.13;
      feedback.gain.value = 0.27;
      delay.delayTime.value = 0.375;
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2800;
      convolver.buffer = this.impulse;
      dry.connect(music);
      space.connect(convolver); convolver.connect(wet); wet.connect(music);
      echo.connect(delay); delay.connect(delayFilter); delayFilter.connect(feedback); feedback.connect(delay);
      delayFilter.connect(delayWet); delayWet.connect(music);
      music.connect(output); output.connect(this.compressor);
      const when = this.anchor;
      output.gain.setValueAtTime(time >= 296 ? (300 - time) / 4 : 1, when);
      if (time < 296) output.gain.setValueAtTime(1, when + 296 - time);
      output.gain.linearRampToValueAtTime(0, when + 300 - time);
      music.gain.setValueAtTime(time >= 235 && time < 240 ? 0 : 1, when);
      if (time < 234.86) music.gain.setValueAtTime(1, when + 234.86 - time);
      if (time < 235) music.gain.linearRampToValueAtTime(0, when + 235 - time);
      if (time < 240) { music.gain.setValueAtTime(0, when + 240 - time); music.gain.linearRampToValueAtTime(1, when + 240.3 - time); }
      return { output, music, dry, space, echo, nodes };
    }

    _stopTransport() {
      if (this.timer !== null) { global.clearInterval(this.timer); this.timer = null; }
      const old = this.transport;
      this.transport = null;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (old) {
        old.output.gain.cancelScheduledValues(now);
        old.output.gain.setValueAtTime(old.output.gain.value, now);
        old.output.gain.linearRampToValueAtTime(0, now + 0.018);
      }
      for (const voice of Array.from(this.voices)) {
        if (!old || voice.transport === old) { try { voice.source.stop(now + 0.021); } catch (_) { /* already ended */ } }
      }
      if (old) global.setTimeout(() => { old.nodes.forEach((node) => { try { node.disconnect(); } catch (_) { /* disconnected */ } }); }, 65);
    }

    _own(source, nodes, when, duration, offset = 0) {
      const transport = this.transport;
      const voice = { source, nodes, transport };
      this.voices.add(voice);
      source.onended = () => {
        this.voices.delete(voice);
        nodes.forEach((node) => { try { node.disconnect(); } catch (_) { /* disconnected */ } });
      };
      if (source.buffer) source.start(when, offset % source.buffer.duration);
      else source.start(when);
      source.stop(when + Math.max(0.015, duration));
    }

    _route(node, reverb = 0, delay = 0, pan = 0, texture = false) {
      const nodes = [];
      let output = node;
      if (this.ctx.createStereoPanner) {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
        node.connect(panner); output = panner; nodes.push(panner);
      }
      output.connect(texture ? this.transport.output : this.transport.dry);
      if (!texture && reverb > 0) {
        const gain = this.ctx.createGain(); gain.gain.value = reverb; output.connect(gain); gain.connect(this.transport.space); nodes.push(gain);
      }
      if (!texture && delay > 0) {
        const gain = this.ctx.createGain(); gain.gain.value = delay; output.connect(gain); gain.connect(this.transport.echo); nodes.push(gain);
      }
      return nodes;
    }

    _tone(note, when, duration, volume, options = {}) {
      if (!this.transport || volume <= 0) return;
      const ctx = this.ctx;
      const source = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.type = options.wave || 'triangle';
      source.frequency.setValueAtTime(midi(note), when);
      source.detune.value = options.detune || 0;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(options.cutoff || 2200, when);
      filter.Q.value = options.resonance || 0.6;
      const attack = Math.min(options.attack || 0.008, duration * 0.2);
      const release = Math.min(options.release || 0.12, duration * 0.5);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), when + attack);
      gain.gain.setValueAtTime(volume, when + Math.max(attack, duration - release));
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(filter); filter.connect(gain);
      const extra = this._route(gain, options.reverb || 0, options.delay || 0, options.pan || 0, options.texture || false);
      this._own(source, [source, filter, gain, ...extra], when, duration + 0.01);
    }

    _noise(when, duration, volume, frequency, options = {}) {
      if (!this.transport) return;
      const source = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      source.buffer = this.noise; source.loop = true;
      filter.type = options.type || 'highpass';
      filter.frequency.setValueAtTime(frequency, when);
      if (options.endFrequency) filter.frequency.exponentialRampToValueAtTime(options.endFrequency, when + duration);
      filter.Q.value = options.q || 0.7;
      const attack = Math.min(options.attack || 0.002, duration / 3);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(volume, when + attack);
      if (options.sustain) gain.gain.setValueAtTime(volume, when + Math.max(attack, duration - 0.3));
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(filter); filter.connect(gain);
      const extra = this._route(gain, options.reverb || 0, 0, options.pan || 0, options.texture || false);
      this._own(source, [source, filter, gain, ...extra], when, duration + 0.01, options.offset || 0);
    }

    _kick(when, power = 1) {
      const source = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      source.frequency.setValueAtTime(145, when);
      source.frequency.exponentialRampToValueAtTime(45, when + 0.115);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.42 * power, when + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.39);
      source.connect(gain); gain.connect(this.transport.dry);
      this._own(source, [source, gain], when, 0.41);
      this._noise(when, 0.018, 0.035 * power, 2800);
    }

    _snare(when, power = 1) {
      this._noise(when, 0.145, 0.095 * power, 1800, { type: 'highpass', reverb: 0.35 });
      this._tone(50, when, 0.09, 0.038 * power, { wave: 'triangle', cutoff: 1800 });
      this._noise(when + 0.017, 0.07, 0.04 * power, 2600, { reverb: 0.2 });
    }

    _pad(time, when, duration) {
      if (time >= 235 && time < 240 || time >= 300 || duration < 0.05) return;
      const chord = CHORDS[Math.floor(time / CHORD_SECONDS) % CHORDS.length];
      const section = sectionAt(time);
      const volume = section === 'opening' ? 0.008 + Math.min(time, 18) * 0.0008 : section === 'memories' ? 0.024 : 0.018;
      chord.notes.forEach((note, index) => {
        this._tone(note, when, duration, volume, { wave: 'sine', cutoff: 1600, attack: 0.6, release: 0.9, reverb: 1.25, pan: (index - 1.5) * 0.35, detune: index % 2 ? 5 : -5 });
        if (section === 'memories' || section === 'finale') this._tone(note + 12, when + 0.015, Math.max(0.05, duration - 0.015), volume * 0.27, { wave: 'triangle', cutoff: 1800, attack: 0.8, release: 0.8, reverb: 1.7, pan: (1.5 - index) * 0.35 });
      });
    }

    _remainingChord(time) {
      const nextChord = (Math.floor((time + 0.00001) / CHORD_SECONDS) + 1) * CHORD_SECONDS;
      const nextBoundary = BOUNDARIES.find((value) => value > time + 0.00001) || DURATION;
      return Math.max(0, Math.min(nextChord, nextBoundary) - time - 0.025);
    }

    _restoreSustains(time) {
      const when = this.anchor;
      const isChordBoundary = Math.abs(time / CHORD_SECONDS - Math.round(time / CHORD_SECONDS)) < 0.00001;
      const isActBoundary = BOUNDARIES.some((value) => Math.abs(value - time) < 0.00001);
      if (!isChordBoundary && !isActBoundary) this._pad(time, when, this._remainingChord(time));
      if (time > 0 && time < 6) this._vinyl(time, when, 6 - time);
      if (time > 235 && time < 239) this._rewind(when, 239 - time, time - 235);
    }

    _vinyl(time, when, duration) {
      this._noise(when, duration, 0.012, 1600, { type: 'lowpass', sustain: true, texture: true, offset: time });
    }

    _rewind(when, duration = 4, offset = 0) {
      this._noise(when, duration, 0.11, Math.max(650, 5800 - offset * 1050), { type: 'bandpass', endFrequency: 420, attack: 0.025, q: 1.5, texture: true });
      const source = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      source.type = 'sawtooth';
      source.frequency.setValueAtTime(Math.max(70, 640 - offset * 135), when);
      source.frequency.exponentialRampToValueAtTime(44, when + duration);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.018, when + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(gain); gain.connect(this.transport.output);
      this._own(source, [source, gain], when, duration + 0.01);
      for (let index = Math.ceil(offset * 8); index < 30; index++) {
        const local = index / 8 - offset;
        if (local >= 0 && local < duration) this._noise(when + local, 0.035, 0.025, 900 + (index % 5) * 360, { type: 'bandpass', pan: index % 2 ? -0.45 : 0.45, texture: true });
      }
    }

    _impact(when, power = 1) {
      this._noise(when, 1.25, 0.08 * power, 6500, { type: 'highpass', reverb: 1.5 });
      this._tone(36, when, 1.2, 0.1 * power, { wave: 'sine', cutoff: 500, reverb: 0.6, release: 1 });
    }

    _schedule() {
      if (!this.playing || !this.ctx || !this.transport) return;
      const current = this.getTime();
      if (current >= DURATION) { this.position = DURATION; this.playing = false; this._stopTransport(); return; }
      const horizon = Math.min(DURATION - 0.001, current + 1.2);
      let safety = 0;
      while (this.nextStep * STEP <= horizon && safety++ < 32) {
        const step = this.nextStep++;
        const time = step * STEP;
        if (time < this.position - 0.00001 || time < current - 0.1) continue;
        const when = Math.max(this.ctx.currentTime + 0.003, this.anchor + time - this.position);
        this._step(time, step, when);
      }
    }

    _step(time, step, when) {
      const section = sectionAt(time);
      const beatStep = step % 16;
      const chord = CHORDS[Math.floor(time / CHORD_SECONDS) % CHORDS.length];
      if (step % 64 === 0 || BOUNDARIES.includes(time)) this._pad(time, when, this._remainingChord(time));
      if (time === 0) this._vinyl(0, when, 6);
      if (time === 2) {
        this._noise(when, 0.028, 0.15, 1200, { type: 'lowpass', texture: true });
        this._tone(42, when, 0.16, 0.07, { wave: 'sine', texture: true });
      }
      if ([0.875, 1.625, 3.375, 4.25, 5.125].includes(time)) this._noise(when, 0.007, 0.024, 1800, { type: 'lowpass', texture: true });
      if (time === 12 || time === 278) this._noise(when, time === 12 ? 7.8 : 1.8, 0.055, 800, { type: 'bandpass', endFrequency: 7200, attack: time === 12 ? 7 : 1.5, q: 0.4, reverb: 0.6 });
      if ([10, 20, 55, 145, 190, 240, 280, 290].includes(time)) this._impact(when, time === 190 ? 0.5 : 0.8);
      if (time === 235) this._rewind(when);
      if (section === 'rewind') return;
      if (time < 5 || time >= 298) return;

      let power = 0.82;
      if (section === 'opening') power = 0.22 + (time - 5) / 25;
      if (section === 'stars') power = 0.65;
      if (section === 'memories') power = 0.38;
      if (section === 'backstage') power = 0.58;
      if (section === 'finale') power = Math.min(1, 0.64 + (time - 280) / 28);

      const sparse = section === 'memories';
      if (step % 4 === 0 && (!sparse || beatStep === 0 || beatStep === 8) && (time >= 12 || step % 8 === 0)) this._kick(when, power);
      if ((beatStep === 4 || beatStep === 12) && time >= 14 && (!sparse || beatStep === 12)) this._snare(when, power);
      if (step % 2 === 0 && time >= 10) this._noise(when, beatStep % 4 === 2 ? 0.085 : 0.035, (beatStep % 4 === 2 ? 0.025 : 0.016) * power, 6600, { pan: beatStep % 4 === 2 ? 0.32 : -0.32 });
      if ((section === 'hits' || section === 'feats' || section === 'finale') && [7, 14, 15].includes(beatStep)) this._noise(when, 0.027, 0.013 * power, 7200, { pan: beatStep % 2 ? -0.5 : 0.5 });

      if (!sparse && time >= 14 && [0, 3, 6, 8, 11, 14].includes(beatStep)) {
        const note = chord.root + (beatStep === 11 ? 12 : beatStep === 6 ? 7 : 0);
        this._tone(note, when + 0.015, beatStep === 0 ? 0.27 : 0.19, 0.105 * power, { wave: 'triangle', cutoff: 450, release: 0.085 });
        this._tone(note + 12, when + 0.015, 0.15, 0.021 * power, { wave: 'sawtooth', cutoff: 680, release: 0.08 });
      }
      if (sparse && beatStep === 0) this._tone(chord.root + 12, when, 1.8, 0.045, { wave: 'sine', cutoff: 800, release: 1.2, reverb: 0.75 });

      const arpEvery = section === 'hits' || section === 'feats' || section === 'finale' ? 2 : 4;
      if (step % arpEvery === 0 && time >= 20) {
        const patternIndex = Math.floor(step / arpEvery) % chord.melody.length;
        const note = chord.melody[patternIndex];
        const answer = section === 'feats' && step % 16 >= 8;
        this._tone(note + (answer ? -12 : 0), when + (step % 4 ? 0.018 : 0), sparse ? 0.9 : 0.22, (sparse ? 0.025 : 0.023) * power, { wave: sparse ? 'sine' : 'triangle', cutoff: sparse ? 2600 : 3800, attack: 0.006, release: sparse ? 0.7 : 0.17, reverb: sparse ? 1.8 : 0.8, delay: 0.85, pan: answer ? 0.55 : (patternIndex % 2 ? -0.3 : 0.3) });
      }
      if (section === 'finale' && beatStep === 0 && time < 296) {
        chord.notes.slice(1).forEach((note, index) => this._tone(note + 12, when + index * 0.045, 1.1, 0.018 * power, { wave: 'triangle', cutoff: 4200, attack: 0.02, release: 0.8, reverb: 1.3, delay: 0.4, pan: (index - 1) * 0.4 }));
      }
      if (time === 297) {
        this._vinyl(time, when, 2.9);
        this._tone(48, when, 2.9, 0.06, { wave: 'sine', release: 2, reverb: 1.7 });
      }
    }

    dispose() {
      this.pause();
      if (this.ctx) {
        const ctx = this.ctx;
        this.ctx = null;
        ctx.close().catch(() => {});
      }
      this.initialized = false;
      this._initPromise = null;
    }
  }

  global.WrappedAudio = WrappedAudio;
})(window);

