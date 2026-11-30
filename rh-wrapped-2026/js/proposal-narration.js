/* Transporte da narração: o relógio dos arquivos conduz marcadores e legendas. */
(function (root) {
  'use strict';
  const clamp = (value, max = 1) => Math.min(max, Math.max(0, Number(value) || 0));
  class ProposalNarration {
    constructor(options = {}) {
      this.options = options; this.tracks = new Map(); this.sequence = 0; this.key = null;
      this.position = 0; this.playing = false; this.starting = false; this.finished = false;
      this.error = ''; this.marker = -1; this.pending = null; this.level = 0; this.buffering = false;
      this.ctx = null; this.meters = new Map();
      for (const [key, config] of Object.entries(options.config?.tracks || {})) {
        const source = options.media?.(config.audioSrc);
        if (!source || !Number.isFinite(config.duration) || config.duration <= 0) continue;
        const audio = new (options.Audio || root.Audio)(source); audio.preload = 'auto';
        const timeline = (config.timeline || []).filter(item => Number.isFinite(item.at) && item.at >= 0 && [0, 1, 3].includes(item.act) && Number.isInteger(item.page) && item.page >= 0).slice().sort((a, b) => a.at - b.at);
        this.tracks.set(key, { config, audio, timeline });
        audio.addEventListener('loadedmetadata', () => { if (this.key === key && this.pending) this._position(this.pending.target); });
        audio.addEventListener('seeked', () => this._settle());
        audio.addEventListener('canplay', () => { if (this.key === key) this.buffering = false; });
        audio.addEventListener('ended', () => { if (this.key === key && this.playing && !this.starting && !this.pending && !audio.seeking && audio.currentTime >= this._duration() - 0.1 && (typeof audio.ended !== 'boolean' || audio.ended)) this._finish(); });
        for (const event of ['error', 'waiting', 'stalled']) audio.addEventListener(event, () => {
          if (this.key !== key || !(this.playing || this.starting)) return;
          if (event !== 'error' && (this.starting || this.pending || audio.seeking)) { this.buffering = true; return; }
          this._fail(event === 'error' ? 'Não foi possível reproduzir a narração. Retome para tentar novamente.' : 'A narração está aguardando o áudio. Retome quando a conexão estiver disponível.');
        });
      }
    }
    get enabled() { return this.tracks.size > 0; }
    _duration() { const item = this.tracks.get(this.key); return item ? Number.isFinite(item.audio.duration) && item.audio.duration > 0 ? item.audio.duration : item.config.duration : 0; }
    _position(time) {
      const item = this.tracks.get(this.key); if (!item) return;
      this.position = clamp(time, this._duration()); this.pending = { target: this.position, sequence: this.sequence };
      try { item.audio.currentTime = this.position; } catch (_) { if (item.audio.readyState !== 0) this._fail('Não foi possível buscar o trecho da narração. Retome para tentar novamente.'); }
      this._settle();
    }
    _settle() {
      const audio = this.tracks.get(this.key)?.audio;
      if (!this.pending || !audio || audio.readyState === 0 || audio.seeking || this.pending.sequence !== this.sequence || Math.abs(audio.currentTime - this.pending.target) > 0.4) return false;
      this.pending = null; return true;
    }
    _markers(reason, force = false) {
      const timeline = this.tracks.get(this.key)?.timeline || [];
      let index = -1; for (let i = 0; i < timeline.length && timeline[i].at <= this.position; i++) index = i;
      if (index >= 0 && (force || index !== this.marker)) { this.marker = index; this.options.onMarker?.(timeline[index], { key: this.key, reason }); }
    }
    select(key, time = 0, options = {}) {
      if (!this.tracks.has(key)) return false;
      this.stop(); this.key = key; this.finished = false; this.error = ''; this.marker = -1;
      this._position(time); if (options.emit !== false) this._markers('select', true); return true;
    }
    async play(key = this.key, options = {}) {
      if (!this.tracks.has(key)) return false;
      if (this.finished && key === this.key && options.time == null) return false;
      if (key === this.key && options.time == null && this.position >= this._duration()) { this._finish(); return true; }
      if (key !== this.key || options.time != null) this.select(key, options.time ?? 0, { emit: false });
      const sequence = ++this.sequence, item = this.tracks.get(key);
      this.playing = true; this.starting = true; this.error = ''; this.finished = false;
      this._position(this.position); this._markers('play');
      this._meter(item.audio);
      try {
        if (item.audio.error) { item.audio.load(); this._position(this.position); }
        await item.audio.play();
        if (sequence !== this.sequence) { if (!this.playing || this.key !== key) item.audio.pause(); return false; }
        this.starting = false; this.buffering = false; return true;
      } catch (_) { if (sequence === this.sequence) this._fail('A narração não pôde iniciar. Clique em Retomar para tentar novamente.'); return false; }
    }
    _capture() {
      const audio = this.tracks.get(this.key)?.audio; if (!audio) return false;
      this._settle(); if (this.pending || audio.seeking || audio.readyState === 0) return false;
      if (Number.isFinite(audio.currentTime)) this.position = clamp(audio.currentTime, this._duration()); return true;
    }
    tick() {
      if (!this.playing || this.starting || !this._capture()) { this.level = 0; return this.getState(); }
      if (this.tracks.get(this.key)?.audio.paused) { this._fail('A narração foi pausada. Clique em Retomar para continuar.'); return this.getState(); }
      this._markers('time');
      if (this.position >= this._duration()) this._finish();
      return this.getState();
    }
    pause() {
      this._capture(); this.sequence++; this.playing = false; this.starting = false; this.level = 0; this.buffering = false;
      this.tracks.get(this.key)?.audio.pause(); return this.getState();
    }
    stop(options = {}) {
      this.pause(); this.pending = null;
      if (options.clear) { this.key = null; this.position = 0; this.marker = -1; this.finished = false; this.error = ''; }
    }
    seek(time, options = {}) {
      const key = this.key, play = options.play ?? this.playing;
      if (!key) return; this.select(key, time, { emit: options.emit !== false }); if (play) return this.play(key);
    }
    setMuted(value) { this.muted = Boolean(value); for (const item of this.tracks.values()) item.audio.muted = this.muted; }
    anchor(act, page = 0) {
      const key = act === 3 ? 'finale' : 'opening', item = this.tracks.get(key); if (!item) return null;
      const exact = item.timeline.find(marker => marker.act === act && marker.page === page);
      return { key, time: exact?.at ?? item.timeline.find(marker => marker.act === act)?.at ?? 0 };
    }
    _finish() {
      if (this.finished || !this.key) return;
      const key = this.key; this.position = this._duration(); this._markers('time');
      this.sequence++; this.playing = false; this.starting = false; this.finished = true; this.level = 0;
      this.tracks.get(key).audio.pause(); this.options.onEnded?.(key);
    }
    _fail(message) { this.pause(); this.error = message; this.options.onError?.(message); }
    _meter(audio) {
      const Context = root.AudioContext || root.webkitAudioContext; if (!Context) return;
      try {
        this.ctx ||= new Context();
        Promise.resolve(this.ctx.resume()).then(() => {
          if (this.ctx.state !== 'running' || this.meters.has(audio)) return;
          try { const source = this.ctx.createMediaElementSource(audio), analyser = this.ctx.createAnalyser(); analyser.fftSize = 256; source.connect(analyser); analyser.connect(this.ctx.destination); this.meters.set(audio, { analyser, bytes: new Uint8Array(analyser.fftSize) }); } catch (_) { /* O áudio nativo permanece como contingência. */ }
        }).catch(() => {});
      } catch (_) { /* Sem medição: apenas indicador textual de fala. */ }
    }
    getState() {
      const item = this.tracks.get(this.key), caption = item?.config.captions?.find(line => this.position >= line.start && this.position < line.end);
      const speaking = Boolean(this.playing && !this.starting && !this.pending && !this.buffering && caption), meter = item && this.meters.get(item.audio);
      if (speaking && meter && this.ctx?.state === 'running') {
        meter.analyser.getByteTimeDomainData(meter.bytes); let sum = 0; for (const value of meter.bytes) sum += ((value - 128) / 128) ** 2;
        this.level = this.level * 0.72 + clamp(Math.sqrt(sum / meter.bytes.length) * 3) * 0.28;
      } else this.level = 0;
      return { key: this.key, time: this.position, duration: this._duration(), playing: this.playing, starting: this.starting, buffering: this.buffering, finished: this.finished, error: this.error, speaker: item?.config.speaker || null, caption: caption?.text || '', speaking, level: this.level, measured: Boolean(meter) };
    }
  }
  root.ProposalNarration = ProposalNarration;
  if (typeof module !== 'undefined' && module.exports) module.exports = ProposalNarration;
})(typeof window !== 'undefined' ? window : globalThis);
