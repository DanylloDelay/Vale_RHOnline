/* Proposta híbrida: quatro atos, mídias locais e legendas guiadas pelo áudio. */
(async () => {
  'use strict';
  if (window.ProposalWorkspace?.ready) await window.ProposalWorkspace.ready;
  const C = window.PROPOSAL_CONTENT;
  const $ = id => document.getElementById(id);
  if (!C || !window.ProposalFlow) return;
  const flow = new window.ProposalFlow(C);
  const lyrics = new window.ProposalLyrics(C.clip.lyrics);
  let lyricIndex = -2, lyricWord = -2, lyricSpans = [];
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, Number(n) || 0));
  const ease = n => 1 - (1 - clamp(n)) ** 3;
  const smooth = n => { const p = clamp(n); return p * p * (3 - 2 * p); };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const lines = value => esc(value).replace(/\n/g, '<br>');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const localMedia = value => window.ProposalWorkspace
    ? window.ProposalWorkspace.resolveMedia(value)
    : typeof value === 'string' && /^assets\/[a-z0-9_./ -]+$/i.test(value) && !value.includes('..') ? value : '';
  const timecode = time => `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
  const record = cls => `<div class="vinyl ${cls || ''}"><div class="vinyl-label"><span>RH<br>WRAPPED</span><b>${C.year}</b></div></div>`;
  const gallery = window.ProposalGallery ? new window.ProposalGallery({ container: $('p-clip-content'), photos: C.clip.photos, localMedia, escape: esc, reduced }) : null;

  /* A guia serve para experimentar ritmo. Não deriva da letra ou de uma música comercial. */
  class GuideAudio {
    constructor() { this.ctx = null; this.nodes = new Set(); this.timer = null; this.running = false; this.muted = false; }
    async unlock() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('Web Audio indisponível');
      if (!this.ctx) {
        this.ctx = new Context({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.3;
        this.master.connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * 0.08), this.ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        let seed = 2026;
        for (let i = 0; i < samples.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; samples[i] = (seed / 4294967296 * 2 - 1) * (1 - i / samples.length); }
      }
      await this.ctx.resume();
      if (this.ctx.state !== 'running') throw new Error('Áudio suspenso pelo navegador');
    }
    tone(at, frequency, length, level, type = 'sine', bend = false) {
      const oscillator = this.ctx.createOscillator(), gain = this.ctx.createGain();
      oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, at);
      if (bend) oscillator.frequency.exponentialRampToValueAtTime(42, at + length);
      gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      oscillator.connect(gain); gain.connect(this.bus); oscillator.start(at); oscillator.stop(at + length + 0.02);
      this.nodes.add(oscillator);
      oscillator.onended = () => { this.nodes.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
    }
    hat(at, level) {
      const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
      source.buffer = this.noise; filter.type = 'highpass'; filter.frequency.value = 6500;
      gain.gain.setValueAtTime(level, at); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
      source.connect(filter); filter.connect(gain); gain.connect(this.bus); source.start(at); source.stop(at + 0.06);
      this.nodes.add(source); source.onended = () => { this.nodes.delete(source); source.disconnect(); filter.disconnect(); gain.disconnect(); };
    }
    schedule() {
      const step = 60 / C.clip.bpm / 2;
      while (this.cursor * step < this.getTime() + 0.15 && this.cursor * step < C.clip.duration) {
        const time = this.cursor * step, at = this.anchor + time;
        if (at >= this.ctx.currentTime) {
          if (this.cursor % 2 === 0) {
            this.tone(at, 128, 0.17, 0.38, 'sine', true);
            const root = [65.41, 51.91, 58.27, 43.65][Math.floor(time / 4) % 4];
            this.tone(at, root, 0.22, 0.12, 'triangle');
            if (this.cursor % 8 === 0) [2, 2.5, 3].forEach(ratio => this.tone(at, root * ratio, 1.4, 0.035, 'triangle'));
          }
          this.hat(at, this.cursor % 2 ? 0.045 : 0.025);
        }
        this.cursor++;
      }
    }
    play(time) {
      this.stop(); this.running = true; this.position = time;
      this.anchor = this.ctx.currentTime - time + 0.025;
      this.cursor = Math.ceil(time / (60 / C.clip.bpm / 2));
      this.bus = this.ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(this.master);
      this.schedule(); this.timer = window.setInterval(() => this.schedule(), 50);
    }
    getTime() { return this.running ? Math.max(this.position, this.ctx.currentTime - this.anchor) : this.position || 0; }
    stop() {
      if (this.running) this.position = this.getTime();
      this.running = false; window.clearInterval(this.timer); this.timer = null;
      for (const node of this.nodes) { try { node.stop(); } catch (_) { /* já encerrado */ } }
      this.nodes.clear(); if (this.bus) this.bus.disconnect(); this.bus = null;
    }
    setMuted(value) { this.muted = value; if (this.ctx) this.master.gain.setTargetAtTime(value ? 0 : 0.3, this.ctx.currentTime, 0.015); }
  }

  const guide = new GuideAudio();
  const audioPath = localMedia(C.clip.audioSrc);
  const track = audioPath ? new Audio(audioPath) : null;
  if (track) { track.preload = 'auto'; track.addEventListener('error', () => failAudio('Não foi possível abrir a música. Confira o arquivo local e pressione retomar para tentar novamente.')); }
  let audioFailed = false, startingAudio = false, soundSequence = 0, pendingSeek = null;
  let seekPointerActive = false;
  let phaseBase = 0, phaseAnchor = performance.now();
  let motionPaused = false, renderKey = '', cueIndex = -1, noticeUntil = 0, controlsUntil = 0;
  let transitionAt = -10000, previousFrame = performance.now(), frames = 0, frameMs = 0;
  const STARS_HANDOFF_DURATION = 4.2, STARS_REVEAL_AT = 2.55;
  const FINALE_HANDOFF_DURATION = 4.6, FINALE_REVEAL_AT = 2.7;
  let starsBridge = false, starsIntroDelay = 0, starsOpeningTime = 0, starsNarrationAt = null;
  let finaleBridge = false, finaleBridgeCovered = false, finaleIntroDelay = 0;
  let finaleNarrationPending = false;
  let clipBridge = false, clipRevealAt = null, clipRevealSpin = 0, clipEntryCovered = false, clipTailSuppressed = false, outroSuppressed = false;
  const scenes = ['opening', 'stars', 'clip', 'finale'].map(id => $('p-' + id));
  const opacity = (element, value) => { if (element) element.style.opacity = clamp(value); };
  const transform = (element, value) => { if (element) element.style.transform = value; };
  const phaseTime = () => phaseBase + (motionPaused ? 0 : (performance.now() - phaseAnchor) / 1000);
  const resetPhase = () => { phaseBase = 0; phaseAnchor = performance.now(); motionPaused = false; };
  function cancelBridges() {
    starsBridge = false; starsIntroDelay = 0; starsNarrationAt = null;
    finaleBridge = false; finaleBridgeCovered = false; finaleIntroDelay = 0; finaleNarrationPending = false; clipBridge = false; clipRevealAt = null;
  }
  function startFinaleBridge(enabled = true) {
    cancelBridges(); finaleBridge = enabled && !reduced;
    finaleIntroDelay = finaleBridge ? FINALE_REVEAL_AT : 0;
    finaleNarrationPending = enabled && Boolean(narration?.tracks.has('finale'));
  }
  const narrationConfig = C.narration || window.PROPOSAL_NARRATION;
  const narration = narrationConfig?.enabled && window.ProposalNarration ? new window.ProposalNarration({
    config: narrationConfig, media: localMedia,
    onMarker(marker, meta) {
      if (flow.state.started && flow.state.act === marker.act && flow.state.page === marker.page) return;
      action(() => {
        flow.goAct(marker.act, { play: false });
        const length = marker.act === 1 ? C.manualPages.length : marker.act === 3 ? C.finale.pages.length : 1;
        flow.state.page = Math.min(length - 1, marker.page);
      }, { capture: false, narration: true, narrationAt: marker.at, transition: meta.reason === 'time' ? 'advance' : undefined });
    },
    onEnded(key) {
      if (key === 'opening') { const tail = narrationConfig.tracks?.opening?.handoff; narration.stop({ clear: true }); action(() => flow.goAct(2), { capture: false, narration: true, transition: tail ? undefined : 'clip', clipTailEnd: Boolean(tail), clipTailSpin: tail ? (tail.end - tail.start) * 18 : 0 }); }
      else { phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = true; render(performance.now()); }
    },
    onError(message) { phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = true; notify(message); render(performance.now()); }
  }) : null;
  function openingTail(s = flow.snapshot(), state = narration?.getState()) {
    const timing = narrationConfig?.tracks?.opening?.handoff;
    return !clipTailSuppressed && timing && state?.key === 'opening' && state.time >= timing.start && s.act === 1 ? { time: Math.max(0, state.time - timing.start), duration: Math.max(0.1, timing.end - timing.start) } : null;
  }
  function selectNarration(s, play = false, revealedPage = false) {
    if (!narration?.enabled) return;
    if (s.act === 2) { narration.stop({ clear: true }); return; }
    const anchor = narration.anchor(s.act, s.page); if (!anchor) return;
    const revealAt = narrationConfig?.tracks?.opening?.stars?.revealAt;
    if (revealedPage && s.act === 1 && s.page === 0 && Number.isFinite(revealAt)) anchor.time = revealAt;
    narration.select(anchor.key, anchor.time, { emit: false }); narration.setMuted(s.muted);
    clipTailSuppressed = false; outroSuppressed = false;
    if (play) { motionPaused = false; narration.play(anchor.key); }
  }

  function notify(message) { $('p-status').textContent = message; $('p-status').classList.add('visible'); noticeUntil = performance.now() + 4500; }
  function stopSound() { soundSequence++; pendingSeek = null; guide.stop(); if (track) track.pause(); startingAudio = false; }
  function settleTrackSeek() {
    if (!pendingSeek || pendingSeek.sequence !== soundSequence || pendingSeek.waitingMetadata || track.seeking || track.readyState === 0) return false;
    if (Math.abs(track.currentTime - pendingSeek.target) > 0.4) return false;
    pendingSeek = null;
    return true;
  }
  function positionTrack(time) {
    pendingSeek = { target: time, sequence: soundSequence, requestedAt: performance.now(), waitingMetadata: track.readyState === 0 };
    try { track.currentTime = time; }
    catch (error) { if (!pendingSeek.waitingMetadata) throw error; }
    settleTrackSeek();
  }
  if (track) {
    track.addEventListener('seeked', settleTrackSeek);
    track.addEventListener('loadedmetadata', () => {
      if (!pendingSeek || pendingSeek.sequence !== soundSequence || flow.state.act !== 2) return;
      const target = pendingSeek.target;
      pendingSeek.waitingMetadata = false;
      try { track.currentTime = target; settleTrackSeek(); }
      catch (_) { failAudio('Não foi possível chegar ao trecho escolhido. Clique em retomar para tentar novamente.'); }
    });
  }
  function failAudio(message) {
    audioFailed = true;
    if (flow.state.act === 2) { flow.pause(); stopSound(); }
    notify(message);
    render(performance.now());
  }
  async function syncSound() {
    stopSound();
    const s = flow.snapshot();
    if (s.act !== 2 || clipBridge) return;
    const sequence = soundSequence;
    startingAudio = s.playing;
    try {
      if (track) {
        if (s.playing && track.error) track.load();
        positionTrack(s.time); track.muted = s.muted;
        if (!s.playing) return;
        audioFailed = false;
        await track.play();
        if (sequence !== soundSequence) {
          if (flow.state.act !== 2 || !flow.state.playing) track.pause();
          return;
        }
      } else {
        if (!s.playing) return;
        audioFailed = false;
        await guide.unlock();
        if (sequence !== soundSequence) return;
        guide.setMuted(flow.state.muted); guide.play(s.time);
      }
    } catch (error) {
      if (sequence !== soundSequence) return;
      failAudio('A música não pôde iniciar. Clique em retomar para tentar novamente; o clipe está pausado.');
      console.warn('Áudio da proposta:', error.message);
    } finally {
      if (sequence === soundSequence) startingAudio = false;
    }
  }

  function captureTime(allowBridge = true) {
    const s = flow.snapshot();
    if (s.act !== 2 || !s.playing || startingAudio || clipBridge) return;
    let time;
    if (track) {
      // O relógio do arquivo pode conservar a posição antiga durante o seek.
      // Até a confirmação, o palco e o controle mantêm o destino escolhido.
      settleTrackSeek();
      if (pendingSeek || track.seeking || track.readyState === 0) {
        if (pendingSeek && performance.now() - pendingSeek.requestedAt > 8000) failAudio('A busca na música demorou mais que o esperado. Retome para tentar o trecho novamente.');
        return;
      }
      time = Number.isFinite(track.currentTime) ? track.currentTime : s.time;
    }
    else if (!audioFailed && guide.running) time = guide.getTime();
    else return;
    const next = flow.setTime(time);
    if (next.act !== 2) {
      stopSound(); resetPhase(); renderKey = ''; transitionAt = performance.now();
      startFinaleBridge(allowBridge && next.act === 3);
    }
  }

  function action(callback, options = {}) {
    if (options.capture !== false) captureTime();
    const before = flow.snapshot(), beforePhase = phaseTime();
    const wasClipBridging = clipBridge;
    const preservedReveal = options.transport ? clipRevealAt : null;
    const narrationWasPlaying = narration?.getState().playing;
    if (!options.narration && openingTail(before)) clipTailSuppressed = true;
    const wasBridging = starsBridge || finaleBridge;
    callback();
    const after = flow.snapshot();
    if (!options.narration && narration?.getState().key === 'finale' && (before.act !== after.act || before.page !== after.page || options.restart || options.preview)) outroSuppressed = true;
    // Navegação manual cancela uma passagem em andamento. Saltos e prévias não a reiniciam.
    cancelBridges();
    if (options.narration && after.act === 1 && Number.isFinite(options.narrationAt)) starsNarrationAt = options.narrationAt;
    if (options.transport && before.act === 2 && after.act === 2 && before.time === after.time) clipRevealAt = preservedReveal;
    // Uma busca manual deve mostrar o destino inteiro, inclusive se o salto
    // cruzar uma fronteira por poucos milissegundos com a música pausada.
    if (before.act === 2 && after.act === 2 && before.time !== after.time) gallery?.clear();
    if (before.act !== after.act || before.page !== after.page || !before.started || options.restart) {
      resetPhase(); transitionAt = performance.now(); renderKey = '';
    }
    if (!wasBridging && !reduced && options.transition === 'advance' && before.started && before.act === 0 && after.act === 1 && after.page === 0) {
      const timing = narrationConfig?.tracks?.opening?.stars;
      starsBridge = true; starsIntroDelay = options.narration ? timing && Number.isFinite(timing.revealAt - timing.at) ? timing.revealAt - timing.at : STARS_HANDOFF_DURATION : STARS_REVEAL_AT;
      starsOpeningTime = Math.min(beforePhase, 5.6 + C.areaWords.length * 1.6);
    }
    if (!wasBridging && ['advance', 'finish'].includes(options.transition) && before.act === 2 && after.act === 3) startFinaleBridge();
    if ((options.transition === 'clip' || options.transition === 'advance' && before.act === 1) && after.act === 2 && after.time === 0) { clipBridge = true; clipEntryCovered = true; }
    else if (before.act !== after.act) { clipEntryCovered = Boolean(options.clipTailEnd); if (options.clipTailEnd) { clipRevealAt = 0; clipRevealSpin = options.clipTailSpin || 0; } }
    if (!options.narration && (options.narrationPlay || options.preview || before.act !== after.act || before.page !== after.page || !before.started)) {
      selectNarration(after, !finaleNarrationPending && Boolean(options.narrationPlay || options.narrationContinue && narrationWasPlaying), options.preview || !options.transition);
    }
    if (before.act !== after.act || before.time !== after.time || before.playing !== after.playing || wasClipBridging && !clipBridge && after.act === 2) syncSound();
    render(performance.now()); showControls();
  }

  function buildPeople(page) {
    const plan = C.manualPages[page], team = C.teams.find(item => item.id === plan.teamId);
    $('p-team-title').textContent = team.title;
    $('p-people').innerHTML = plan.peopleIds.map((id, index) => {
      const person = C.people.find(item => item.id === id), image = localMedia(person.image);
      const note = person.note || (image ? team.title : `Retrato a completar · ${String(person.slot).padStart(2, '0')} / ${C.people.length}`);
      const position = /^\d+(?:\.\d+)?% \d+(?:\.\d+)?%$/.test(person.position || '') ? person.position : '50% 50%';
      return `<article class="p-person" data-person-id="${esc(id)}" style="--person-order:${index}"><div class="p-portrait">${image ? `<img src="${esc(image)}" alt="${esc(person.name)}" style="object-fit:${person.fit === 'cover' ? 'cover' : 'contain'};object-position:${position}">` : '<span class="p-portrait-mark" aria-hidden="true">✳</span><span class="p-portrait-label">Retrato a receber</span>'}<span class="p-person-index">${String(person.slot).padStart(2, '0')}</span></div><div class="p-person-info"><b class="p-person-name">${esc(person.name)}</b><span class="p-person-note">${esc(note)}</span></div></article>`;
    }).join('');
    $('p-people').querySelectorAll('img').forEach(image => image.addEventListener('error', () => {
      image.hidden = true; const fallback = document.createElement('span'); fallback.className = 'p-portrait-label'; fallback.textContent = 'Retrato indisponível'; image.after(fallback);
    }, { once: true }));
  }

  function photoFrame(index, label, category) {
    const available = (C.clip.photos || []).filter(photo => localMedia(photo.image) && (!photo.category || photo.category === category));
    const photo = available.length ? available[(index - 1) % available.length] : null;
    return `<figure class="p-photo-frame p-photo-frame--${index}">${photo ? `<img src="${esc(localMedia(photo.image))}" alt="${esc(photo.caption || label)}">` : '<div class="p-photo-abstract"><span aria-hidden="true">✳</span><b>Foto a receber</b></div>'}<figcaption>${esc(photo?.caption || label)}</figcaption></figure>`;
  }

  function metricText(item) {
    const value = item.display ?? Number(item.value).toLocaleString('pt-BR');
    return `${item.prefix || ''}${item.prefix && item.prefix !== '+' ? ' ' : ''}${value}${item.suffix ? (item.suffix === '%' ? '' : ' ') + item.suffix : ''}`;
  }

  const metricCopyKey = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function metricMarkup(cue) {
    const layout = ['total', 'structure', 'online', 'service', 'learning'].includes(cue.layout) ? cue.layout : 'total';
    const hero = cue.hero;
    const online = cue.id?.startsWith('online-');
    const rating = online && /^csat(?:\s*20\d{2})?$/.test(metricCopyKey(hero.display)) && Number.isFinite(hero.value);
    const leadingUnit = /^(?:%|\/\s*\d+(?:[.,]\d+)?)$/.test(String(hero.prefix || '').trim()) ? String(hero.prefix).trim() : '';
    const richOnline = online && (rating || (cue.secondary || []).some(item => item.value == null && /[a-z\u00c0-\u024f]/i.test(String(item.display || ''))));
    const shownHero = rating ? { ...hero, display: String(hero.value).replace('.', ','), prefix: leadingUnit ? '' : hero.prefix, suffix: leadingUnit || hero.suffix } : hero;
    const area = ({
      'structure-total': 'RH Matricial e Projetos',
      pmf: 'Projetos Minério de Ferro',
      engineering: 'Engenharia',
      'operational-services': 'Serviços Operacionais e Segurança Empresarial'
    })[cue.id] || (cue.id?.startsWith('online-') ? 'RH Online' : '');
    const areaNames = new Set([metricCopyKey(area), ...(cue.id === 'pmf' ? ['projetos'] : [])].filter(Boolean));
    const repeatedArea = value => areaNames.has(metricCopyKey(value));
    const kicker = repeatedArea(cue.kicker) || cue.id?.startsWith('online-') && metricCopyKey(cue.kicker) === 'rh online em conexao' ? '' : cue.kicker;
    const title = repeatedArea(cue.title) ? '' : cue.title;
    const copyMode = !kicker && !title ? 'compact' : !kicker ? 'title' : 'full';
    return `<article class="p-metric-layout p-metric-layout--${layout}${richOnline ? ' p-metric-layout--rich-online' : ''}${rating ? ' p-metric-layout--rating' : ''}" data-metric-copy="${copyMode}">
      ${area ? `<p class="p-metric-area">${esc(area)}</p>` : ''}
      ${kicker ? `<p class="p-metric-kicker">${esc(kicker)}</p>` : ''}
      ${title ? `<h2 class="p-metric-title">${lines(title)}</h2>` : ''}
      <div class="p-metric-main">${rating ? `<p class="p-metric-identification">${esc(hero.display)}</p>` : ''}<div class="p-metric-figure" aria-label="${esc(metricText(shownHero))}"><span class="p-metric-prefix">${esc(shownHero.prefix || '')}</span><strong class="p-metric-value">${esc(shownHero.display ?? Number(shownHero.value).toLocaleString('pt-BR'))}</strong><span class="p-metric-suffix">${esc(shownHero.suffix || '')}</span></div><p class="p-metric-label">${esc(hero.shortLabel || hero.label)}</p></div>
      <div class="p-metric-secondary">${(cue.secondary || []).map(item => {
        const label = item.shortLabel || item.label, value = String(item.display || '');
        const kind = /^#/.test(value) ? 'tag' : item.value == null && /^\d{1,2}h(?:\s|$)/i.test(value) ? 'time' : item.value == null && /[a-z\u00c0-\u024f]/i.test(value) ? 'text' : 'number';
        const placeholder = rating && ['tag', 'text'].includes(kind) && /^x$/i.test(String(label || '').trim());
        return `<div class="p-metric-stat" data-metric-value="${kind}"><strong class="p-metric-stat-value">${esc(metricText(item))}</strong>${placeholder ? '' : `<span class="p-metric-stat-label">${esc(label)}</span>`}</div>`;
      }).join('')}</div>
      <p class="p-metric-note">${esc(cue.note || '')}</p>
      <div class="p-metric-orbit" aria-hidden="true"></div>
    </article>`;
  }

  function buildCue(index) {
    cueIndex = index;
    const cue = C.clip.cues[index];
    const heading = document.querySelector?.('.p-clip-heading'); if (heading) heading.hidden = cue.kind === 'metric';
    if (cue.kind === 'gallery') {
      $('p-clip-content').className = 'p-clip-content p-cue--gallery';
      gallery?.render(cue, flow.state.time);
      return;
    }
    gallery?.clear();
    let art = '';
    if (cue.kind === 'curtain' || cue.kind === 'outro') art = record('p-clip-vinyl') + '<span class="p-art-star" aria-hidden="true">✳</span>';
    else if (cue.kind === 'numbers') art = '<div class="p-number-slot"><strong>— —</strong><span>Indicador a receber</span></div>';
    else if (cue.kind === 'projects') art = `<div class="sleeve p-project-sleeve"><span>ESPAÇO PARA<br>UMA GRANDE ENTREGA</span><div class="sleeve-orbit"></div><b>VOL.<br>${C.year}</b></div>${record('p-project-vinyl')}`;
    else if (cue.kind === 'feats') art = `<div class="p-duet">${record('p-duet-first')}${record('p-duet-second')}<span class="p-feat-plus">+</span><span class="p-partner p-partner-a">Área parceira<br><small>a receber</small></span><span class="p-partner p-partner-b">Área parceira<br><small>a receber</small></span></div>`;
    else if (cue.kind === 'photos') art = photoFrame(1, 'Time · projetos · clientes', cue.category) + photoFrame(2, 'Nossos registros', cue.category);
    else if (cue.kind === 'encounters') art = photoFrame(1, 'Encontros · celebrações', cue.category) + photoFrame(2, 'Juntos no mesmo ritmo', cue.category);
    else if (cue.kind === 'backstage') art = '<div class="cassette p-clip-cassette"><div class="cassette-label"><b>O NOSSO LADO B</b><span>◀◀</span><div class="tape-window"><div class="reel"></div><div class="reel"></div></div></div><div class="cassette-foot"></div></div><span class="p-rewind-label">REWIND / MEMÓRIAS EM CONSTRUÇÃO</span>';
    $('p-clip-content').className = `p-clip-content p-cue--${cue.kind}`;
    $('p-clip-content').innerHTML = cue.kind === 'metric' ? metricMarkup(cue) : `<div class="p-cue-copy"><p class="p-cue-kicker">${esc(cue.kicker)}</p><h2 class="p-cue-title">${lines(cue.title)}</h2><p class="p-cue-support">${esc(cue.support)}</p></div><div class="p-cue-art">${art}</div>`;
    $('p-clip-content').querySelectorAll('.p-photo-frame img').forEach(image => image.addEventListener('error', () => {
      image.hidden = true;
      const fallback = document.createElement('div'); fallback.className = 'p-photo-abstract';
      fallback.innerHTML = '<span aria-hidden="true">✳</span><b>Foto indisponível</b>'; image.after(fallback);
    }, { once: true }));
  }

  function animateOpening(time) {
    const word = $('p-opening').querySelector('.p-opening-word');
    const wordsEnd = 1 + C.areaWords.length * 1.6;
    const wordIndex = Math.floor((time - 1) / 1.6);
    if (wordIndex >= 0 && wordIndex < C.areaWords.length) {
      word.textContent = C.areaWords[wordIndex];
      word.dataset.word = String(wordIndex);
      const u = time - 1 - wordIndex * 1.6, p = smooth(u / 0.3) * (1 - smooth((u - 1.2) / 0.4));
      opacity(word, p); transform(word, `translateY(${(1 - p) * 65}px) scale(${0.86 + p * 0.14}) rotate(${-3 + p * 3}deg)`);
    } else opacity(word, 0);
    const combined = smooth((time - wordsEnd - 0.3) / 1.1);
    opacity($('p-opening').querySelector('.p-area-final'), combined);
    transform($('p-opening').querySelector('.p-area-final'), `translateY(${(1 - combined) * 80}px)`);
    const yearReveal = smooth((time - wordsEnd - 1.4) / 1.2);
    opacity($('p-opening').querySelector('.p-year'), yearReveal);
    transform($('p-opening').querySelector('.p-year'), `translateY(${(1 - yearReveal) * 45}px) scale(${0.8 + yearReveal * 0.2})`);
    transform($('p-opening').querySelector('.p-opening-vinyl'), `rotate(${reduced ? 16 : time * 24}deg) scale(${0.92 + smooth(time / 4) * 0.08})`);
    transform($('p-opening').querySelector('.p-tonearm'), `rotate(${-34 + smooth((time - 0.5) / 1.6) * 32}deg)`);
  }

  function animateStars(time) {
    $('p-people').querySelectorAll('.p-person').forEach((card, index) => {
      const p = reduced ? 1 : ease((time - index * 0.13) / 0.85);
      opacity(card, p); transform(card, `translateY(${(1 - p) * 100}px) rotate(${(1 - p) * (index % 2 ? 5 : -5)}deg) scale(${0.88 + p * 0.12})`);
    });
  }

  function animateMetric(time, span) {
    const stage = $('p-clip-content');
    const exit = reduced ? 0 : smooth((time - span + 0.5) / 0.5);
    const intro = reduced ? 1 : ease(time / 0.65);
    const layout = stage.querySelector('.p-metric-layout');
    const rating = layout?.classList.contains('p-metric-layout--rating');
    opacity(layout, intro * (1 - exit));
    transform(layout, `translateY(${(1 - intro) * (rating ? 20 : 55) - exit * 32}px)`);
    const main = stage.querySelector('.p-metric-main');
    const punch = reduced ? 1 : ease((time - 0.12) / 0.75);
    transform(main, `translateY(${(1 - punch) * (rating ? 10 : 55)}px)`);
    opacity(main, punch);
    const pulse = reduced ? 0 : Math.sin(Math.PI * clamp((time - 0.8) / 1.8)) * 0.025;
    transform(stage.querySelector('.p-metric-figure'), `scale(${(1 + pulse).toFixed(5)})`);
    stage.querySelectorAll('.p-metric-stat').forEach((item, index) => {
      const reveal = reduced ? 1 : ease((time - 0.25 - index * 0.15) / 0.65);
      opacity(item, reveal);
      transform(item, `translateX(${(1 - reveal) * 55}px)`);
      const pulse = reduced ? 0 : Math.sin(Math.PI * clamp((time - 1 - index * 0.12) / 1.65)) * 0.015;
      transform(item.querySelector('.p-metric-stat-value'), `scale(${(1 + pulse).toFixed(5)})`);
    });
    transform(stage.querySelector('.p-metric-orbit'), `rotate(${reduced ? 12 : time * 14}deg)`);
  }

  function animateClip(time) {
    const index = flow.cueAt(time);
    if (index !== cueIndex) buildCue(index);
    const cue = C.clip.cues[index], u = time - cue.start, span = cue.end - cue.start;
    if (cue.kind === 'gallery') gallery?.render(cue, time);
    if (cue.kind === 'metric') animateMetric(u, span);
    const arrival = reduced ? 1 : ease(u / 0.85);
    const departure = reduced ? 0 : smooth((u - span + 0.65) / 0.65);
    const copy = $('p-clip-content').querySelector('.p-cue-copy'), art = $('p-clip-content').querySelector('.p-cue-art');
    opacity(copy, arrival * (1 - departure));
    transform(copy, `translateY(${(1 - arrival) * 95 - departure * 50}px)`);
    opacity(art, arrival * (1 - departure));
    transform(art, `translateX(${(1 - arrival) * 170}px) scale(${0.82 + arrival * 0.18 + (reduced ? 0 : Math.sin(u * 0.6) * 0.008)})`);
    $('p-clip-content').querySelectorAll('.vinyl').forEach((disc, i) => transform(disc, `rotate(${reduced ? 16 : (i % 2 ? -1 : 1) * u * 28}deg)`));
    $('p-clip-content').querySelectorAll('.reel').forEach(reel => transform(reel, `rotate(${reduced ? 0 : -u * 230}deg)`));
    $('p-clip-content').querySelectorAll('.p-photo-frame').forEach((frame, i) => {
      const p = reduced ? 1 : ease((u - i * 0.5) / 1.2);
      transform(frame, `translateY(${(1 - p) * 170}px) rotate(${(i ? -7 : 5) + (reduced ? 0 : Math.sin(u * 0.3) * 1.2)}deg) scale(${0.85 + p * 0.15})`);
      opacity(frame, p);
    });
    if (cue.kind === 'numbers') {
      const indicator = cue.indicator || C.clip.indicator;
      if (indicator && Number.isFinite(indicator.value)) {
        $('p-clip-content').querySelector('.p-number-slot strong').textContent = Math.round(indicator.value * ease((u - 0.5) / 2.5)).toLocaleString('pt-BR');
        $('p-clip-content').querySelector('.p-number-slot span').textContent = indicator.label || indicator.unit || '';
      }
    }
    renderLyrics(time);
    const curtainProgress = smooth(time / 0.65);
    $('p-curtain').hidden = clipEntryCovered || time >= 0.7;
    transform($('p-curtain').querySelector('.p-curtain-left'), `translateX(${-curtainProgress * 104}%)`);
    transform($('p-curtain').querySelector('.p-curtain-right'), `translateX(${curtainProgress * 104}%)`);
    opacity($('p-curtain').querySelector('span'), 1 - smooth(time / 0.35));
  }

  function renderLyrics(time) {
    const active = lyrics.at(time), index = active?.index ?? -1;
    const element = $('p-lyric');
    if (index !== lyricIndex) {
      lyricIndex = index; lyricWord = -2;
      element.classList.toggle('has-lyrics', Boolean(active));
      element.classList.toggle('is-instrumental', !active);
      element.dataset.lineId = active ? String(index) : '';
      element.setAttribute('aria-label', active?.line.text || 'Música');
      element.innerHTML = active ? (active.words.length
        ? active.words.map(word => `<span class="lyric-word${window.ProposalLyrics.keywords(word.text) ? ' is-highlight' : ''}">${esc(word.text)}</span>`).join(' ')
        : esc(active.line.text)) : '';
      lyricSpans = Array.from(element.querySelectorAll('.lyric-word'));
    }
    // Muda somente classes de palavras, preservando linhas e posição no palco.
    const wordIndex = active?.wordIndex ?? -1;
    if (wordIndex !== lyricWord || wordIndex === -1) {
      lyricWord = wordIndex;
      lyricSpans.forEach((span, index) => {
        span.classList.toggle('is-singing', index === wordIndex);
        span.classList.toggle('is-past', active.words[index].end <= time);
      });
    }
    $('p-stage').dataset.lyricLine = active?.line.text || '';
    $('p-stage').dataset.lyricWord = active?.words[wordIndex]?.text || '';
  }

  function render(now) {
    const s = flow.snapshot();
    const handoffTime = phaseTime();
    const narrationState = narration?.getState();
    const starsTime = starsNarrationAt != null && narrationState?.key === 'opening' ? Math.max(0, narrationState.time - starsNarrationAt) : handoffTime;
    if (clipRevealAt != null && s.time - clipRevealAt >= 0.9) clipRevealAt = null;
    const tail = openingTail(s), clipHandoffActive = Boolean(tail || (clipBridge || clipRevealAt != null) && s.act === 2);
    const clipHandoff = $('p-clip-handoff');
    if (clipHandoff) {
      clipHandoff.hidden = !clipHandoffActive;
      if (clipHandoffActive) {
        const time = tail ? tail.time : handoffTime, duration = tail ? tail.duration : 4.2;
        const revealing = !tail && !clipBridge && clipRevealAt != null;
        const cover = revealing ? 1 - smooth((s.time - clipRevealAt) / 0.9) : smooth(time / 0.8);
        transform(clipHandoff.querySelector('.p-clip-handoff-left'), `translateX(${reduced ? 0 : -105 * (1 - cover)}%)`);
        transform(clipHandoff.querySelector('.p-clip-handoff-right'), `translateX(${reduced ? 0 : 105 * (1 - cover)}%)`);
        opacity(clipHandoff.querySelector('.p-clip-handoff-left'), reduced ? cover : 1);
        opacity(clipHandoff.querySelector('.p-clip-handoff-right'), reduced ? cover : 1);
        const enter = revealing ? 1 : smooth((time - 0.3) / 0.6), leave = revealing ? smooth((s.time - clipRevealAt) / 0.45) : 0;
        opacity(clipHandoff.querySelector('.p-clip-handoff-copy'), enter * (1 - leave));
        opacity(clipHandoff.querySelector('.p-clip-handoff-record'), enter * (1 - leave));
        transform(clipHandoff.querySelector('.p-clip-handoff-record'), `translate(-50%,-50%) scale(${reduced ? 1 : 0.8 + enter * 0.2}) rotate(${reduced ? 12 : revealing ? clipRevealSpin + (s.time - clipRevealAt) * 18 : time * 18}deg)`);
      }
    }
    if (clipBridge && s.act === 2 && handoffTime >= 4.2 && !motionPaused) { clipBridge = false; clipRevealAt = 0; clipRevealSpin = handoffTime * 18; if (s.playing) syncSound(); }
    const starsHandoffActive = starsBridge && s.started && s.act === 1 && s.page === 0 && starsTime < STARS_HANDOFF_DURATION;
    const holdOpening = starsHandoffActive && starsTime < STARS_REVEAL_AT;
    const starsHandoff = $('p-stars-handoff');
    if (starsHandoff) {
      starsHandoff.hidden = !starsHandoffActive;
      if (starsHandoffActive) {
        const arrive = smooth(starsTime / 0.8), reveal = smooth((starsTime - STARS_REVEAL_AT) / (STARS_HANDOFF_DURATION - STARS_REVEAL_AT));
        opacity(starsHandoff.querySelector('.p-stars-cover'), arrive * (1 - reveal));
        const light = ease((starsTime - 0.2) / 0.8) * (1 - smooth((starsTime - 2.55) / 1.15));
        opacity(starsHandoff.querySelector('.p-stars-beam-left'), light * 0.7);
        opacity(starsHandoff.querySelector('.p-stars-beam-right'), light * 0.65);
        transform(starsHandoff.querySelector('.p-stars-beam-left'), `translateX(${-100 + arrive * 100 - reveal * 80}px) rotate(${-24 + arrive * 12 - reveal * 6}deg)`);
        transform(starsHandoff.querySelector('.p-stars-beam-right'), `translateX(${100 - arrive * 100 + reveal * 80}px) rotate(${24 - arrive * 12 + reveal * 6}deg)`);
        const emblemIn = ease((starsTime - 0.18) / 0.7), emblemOut = smooth((starsTime - 2.6) / 1.1);
        opacity(starsHandoff.querySelector('.p-stars-emblem'), emblemIn * (1 - emblemOut));
        transform(starsHandoff.querySelector('.p-stars-emblem'), `translate(-50%,-50%) scale(${0.68 + emblemIn * 0.32 + emblemOut * 0.18}) rotate(${-26 + emblemIn * 26 + starsTime * 9}deg)`);
        const copyIn = smooth((starsTime - 0.45) / 0.55), copyOut = smooth((starsTime - 2.45) / 0.8);
        opacity(starsHandoff.querySelector('.p-stars-copy'), copyIn * (1 - copyOut));
        transform(starsHandoff.querySelector('.p-stars-copy'), `translateY(${(1 - copyIn) * 72 - copyOut * 42}px)`);
      }
    }
    // O atraso da entrada permanece após o overlay; não se reinicia o relógio no último frame.
    if (starsBridge && !starsHandoffActive) starsBridge = false;
    const handoffActive = finaleBridge && s.started && s.act === 3 && s.page === 0 && handoffTime < FINALE_HANDOFF_DURATION;
    const holdClip = handoffActive && handoffTime < 1.05;
    const handoff = $('p-act-handoff');
    if (handoff) {
      handoff.hidden = !handoffActive;
      if (handoffActive) {
        const cover = smooth(handoffTime / 1.02) * (1 - smooth((handoffTime - FINALE_REVEAL_AT) / 1.85));
        transform(handoff.querySelector('.p-handoff-left'), `translateX(${-105 * (1 - cover)}%)`);
        transform(handoff.querySelector('.p-handoff-right'), `translateX(${105 * (1 - cover)}%)`);
        const enter = ease((handoffTime - 0.25) / 0.75), leave = smooth((handoffTime - 2.8) / 1.05);
        const vinyl = handoff.querySelector('.p-handoff-record');
        opacity(vinyl, enter * (1 - leave));
        transform(vinyl, `translate(-50%,-50%) scale(${0.72 + enter * 0.28 + leave * 0.08}) rotate(${-22 + enter * 22 + handoffTime * 9}deg)`);
        opacity(handoff.querySelector('.p-handoff-copy'), smooth((handoffTime - 0.65) / 0.4) * (1 - smooth((handoffTime - 2.7) / 0.75)));
      }
    }
    if (finaleBridge && !holdClip && !finaleBridgeCovered) {
      gallery?.clear(); finaleBridgeCovered = true;
    }
    if (finaleBridge && !handoffActive) finaleBridge = false;
    if (finaleNarrationPending && !handoffActive && !motionPaused && s.act === 3 && s.page === 0) {
      finaleNarrationPending = false; narration.play('finale', { time: 0 });
    }
    $('p-intro').hidden = s.started;
    scenes.forEach((scene, index) => {
      const visible = s.started && index === (clipBridge ? 1 : holdOpening ? 0 : holdClip ? 2 : s.act);
      scene.hidden = !visible; scene.classList.toggle('is-active', visible); scene.setAttribute('aria-hidden', String(scene.hidden));
    });
    const key = `${s.act}:${s.page}`;
    if (renderKey !== key) {
      renderKey = key;
      if (s.act !== 2 && !holdClip) gallery?.clear();
      if (s.act === 1) buildPeople(s.page);
      if (s.act === 2) cueIndex = -1;
      if (s.act === 3) {
        const page = C.finale.pages[s.page];
        $('p-finale').querySelector('.p-eyebrow span').textContent = page.kicker || '04 / ENCERRAMENTO';
        const phrases = String(page.quote || page.title).split(/(?<=\.)\s+/);
        $('p-finale-message').innerHTML = s.page === 0
          ? `${esc(phrases[0])}<br><em>${esc(phrases.slice(1).join(' '))}</em>`
          : lines(page.title);
        $('p-finale').dataset.page = s.page;
      }
    }
    if (s.started && (s.act === 0 || holdOpening)) animateOpening(holdOpening ? starsOpeningTime : Math.min(phaseTime(), 5.6 + C.areaWords.length * 1.6));
    if (s.started && s.act === 1) animateStars(Math.max(0, starsTime - starsIntroDelay));
    if (s.started && s.act === 2) animateClip(s.time);
    else $('p-curtain').hidden = true;
    if (s.started && s.act === 3) {
      const p = reduced ? 1 : ease((phaseTime() - finaleIntroDelay) / 1.2);
      opacity($('p-finale-message'), p); transform($('p-finale-message'), `translateY(${(1 - p) * 75}px)`);
      transform($('p-finale').querySelector('.p-finale-vinyl'), `rotate(${reduced ? 16 : phaseTime() * 12}deg)`);
    }
    const transition = s.act === 2
      ? (s.time - C.clip.cues[flow.cueAt(s.time)].start) / 1.1
      : phaseTime() / 0.9;
    const disc = $('p-transition-disc');
    opacity(disc, clipHandoffActive || starsHandoffActive || handoffActive || reduced || !s.started || (s.act === 2 && (flow.cueAt(s.time) === 0 || C.clip.cues[flow.cueAt(s.time)].kind === 'gallery')) ? 0 : Math.sin(clamp(transition) * Math.PI) * 0.18);
    transform(disc, `translate(-50%,-50%) scale(${1 + clamp(transition) * 26}) rotate(${clamp(transition) * 90}deg)`);
    $('p-stage').dataset.act = C.acts[clipBridge ? 1 : holdOpening ? 0 : holdClip ? 2 : s.act].id;
    $('p-stage').dataset.handoff = clipHandoffActive ? 'clip-covering' : starsHandoffActive ? (holdOpening ? 'stars-covering' : 'stars-revealing') : handoffActive ? (holdClip ? 'closing' : 'revealing') : '';
    $('p-stage').dataset.cueId = C.clip.cues[flow.cueAt(s.time)].id;
    $('p-stage').dataset.page = String(s.page);
    $('p-stage').dataset.playing = String(s.playing);
    $('p-stage').dataset.clipTime = s.time.toFixed(2);
    $('p-stage').dataset.sound = track ? (audioFailed ? 'unavailable' : 'local-track') : (audioFailed ? 'unavailable' : guide.running ? 'guide-running' : 'guide-ready');
    $('p-stage').dataset.voices = String(guide.nodes.size);
    $('p-stage').dataset.audioContext = guide.ctx?.state || 'not-started';
    $('p-stage').dataset.audioTime = track ? track.currentTime.toFixed(3) : '';
    $('p-stage').dataset.audioDuration = track && Number.isFinite(track.duration) ? track.duration.toFixed(3) : '';
    $('p-stage').dataset.audioPaused = track ? String(track.paused) : '';
    $('p-stage').dataset.seekTarget = pendingSeek ? pendingSeek.target.toFixed(2) : '';
    $('p-app').classList.toggle('is-paused', s.act === 2 ? !s.playing : motionPaused);
    updateUI(s);
    renderOutro(s);
    renderNarrator(s);
    if (now > noticeUntil) $('p-status').classList.remove('visible');
    if (now > controlsUntil) $('p-app').classList.remove('controls-visible');
  }

  function updateUI(s) {
    document.querySelectorAll('button[data-act]').forEach(button => {
      const active = s.started && Number(button.dataset.act) === s.act;
      button.classList.toggle('active', active); button.classList.remove('is-active'); button.setAttribute('aria-current', active ? 'step' : 'false');
    });
    const atEnd = s.act === 3 && s.page === C.finale.pages.length - 1;
    const narrated = narration?.enabled && s.act !== 2;
    const narrationState = narration?.getState();
    const moving = s.act === 2 ? s.playing : narrated ? Boolean(narrationState.playing || narrationState.starting || (starsBridge || finaleBridge || finaleNarrationPending) && !motionPaused) : s.started && !motionPaused;
    $('p-play').textContent = moving ? 'Ⅱ' : '▶';
    $('p-play').setAttribute('aria-label', moving ? 'Pausar' : 'Retomar');
    $('p-prev').disabled = !s.started || s.act === 0;
    $('p-next').disabled = !s.started || atEnd;
    $('p-next').textContent = s.act === 1 && s.page === C.manualPages.length - 1 ? '▶ Iniciar clipe' : s.act === 2 ? 'Próximo trecho →' : 'Avançar →';
    $('p-next').setAttribute('aria-label', s.act === 1 && s.page === C.manualPages.length - 1 ? 'Iniciar clipe' : s.act === 2 ? 'Próximo trecho' : 'Avançar');
    $('p-state').textContent = !s.started ? 'PRONTO PARA COMEÇAR' : s.act === 2 ? (startingAudio ? 'PREPARANDO ÁUDIO' : s.playing ? 'CLIPE · AUTOMÁTICO' : 'CLIPE · PAUSADO') : motionPaused ? 'ANIMAÇÃO PAUSADA' : 'MANUAL · AVANCE QUANDO QUISER';
    if (s.started && narrated) $('p-state').textContent = narrationState.finished ? 'NARRAÇÃO CONCLUÍDA' : moving ? 'NARRAÇÃO · AUTOMÁTICO' : 'NARRAÇÃO · PAUSADA';
    $('p-location').textContent = !s.started ? 'Nosso show.' : `${String(s.act + 1).padStart(2, '0')} / ${C.acts[s.act].title}${s.act === 1 ? ` · tela ${s.page + 1} de ${C.manualPages.length}` : s.act === 3 ? ` · ${s.page + 1} de ${C.finale.pages.length}` : ''}`;
    $('p-clock').textContent = `${timecode(s.time)} / ${timecode(C.clip.duration)}`;
    $('p-clock').hidden = s.act !== 2;
    $('p-seek').disabled = s.act !== 2; $('p-seek').max = C.clip.duration;
    if (!seekPointerActive) $('p-seek').value = s.time;
    $('p-seek').setAttribute('aria-valuetext', `${timecode(s.time)} de ${timecode(C.clip.duration)}`);
    const skip = $('p-clipskip'); if (skip) skip.hidden = s.act !== 2;
    $('p-mute').textContent = s.muted ? 'MUDO' : 'SOM'; $('p-mute').setAttribute('aria-pressed', String(s.muted));
    $('p-mute').setAttribute('aria-label', s.muted ? 'Ativar som' : 'Silenciar som');
  }

  function renderNarrator(s) {
    const card = $('p-narrator'); if (!card) return;
    const state = narration?.getState(), outro = narrationConfig?.tracks?.finale?.outro; card.hidden = !s.started || s.act === 2 || !state?.speaker || Boolean(openingTail(s, state)) || state.key === 'finale' && outro && state.time >= outro.start;
    const speech = narrationConfig?.tracks?.[state?.key]?.speech;
    if (speech && (state.time < Math.max(0, speech.start - (speech.lead || 0)) || state.time >= speech.end)) card.hidden = true;
    if (card.hidden) { window.ProposalNarratorCard?.update(card, { caption: state?.caption || '', visible: false, speakerKey: state?.key }); return; }
    const image = $('p-narrator-image'), source = localMedia(state.speaker.image);
    if (image) { if (image.getAttribute?.('src') !== source) image.src = source; image.style.objectPosition = state.speaker.position || '50% 50%'; }
    card.style.setProperty('--narrator-photo-scale', Math.min(3, Math.max(1, Number(state.speaker.zoom) || 1)));
    card.style.setProperty('--narrator-photo-origin', /^\d+(?:\.\d+)?% \d+(?:\.\d+)?%$/.test(state.speaker.origin || '') ? state.speaker.origin : '50% 30%');
    card.style.setProperty('--narrator-level', state.level || 0); card.dataset.speaking = String(state.speaking);
    card.dataset.state = state.error ? 'error' : state.playing ? 'playing' : 'paused';
    if ($('p-narrator-name')) $('p-narrator-name').textContent = state.speaker.name || '';
    if ($('p-narrator-caption')) $('p-narrator-caption').textContent = state.caption;
    if ($('p-narrator-status')) $('p-narrator-status').textContent = state.speaker.role || '';
    window.ProposalNarratorCard?.update(card, { caption: state.caption, visible: true, speakerKey: state.key });
  }

  function renderOutro(s) {
    const element = $('p-show-outro'); if (!element) return;
    const state = narration?.getState(), timing = narrationConfig?.tracks?.finale?.outro;
    const active = !outroSuppressed && timing && s.act === 3 && state?.key === 'finale' && state.time >= timing.start;
    element.hidden = !active; if (!active) return;
    const time = state.time - timing.start, end = Math.max(0.1, timing.end - timing.start);
    const words = ['RH', 'MATRICIAIS', 'PROJETOS', 'RH ONLINE'], index = Math.min(3, Math.floor(time / 0.85));
    const word = element.querySelector('.p-outro-words'); if (word) word.textContent = words[index];
    const local = time - index * 0.85, fade = smooth(local / 0.25) * (1 - smooth((local - 0.6) / 0.25));
    opacity(word, time < 3.4 ? fade : 0); transform(word, `translateY(${reduced ? 0 : (1 - fade) * 34}px)`);
    const finale = smooth((time - 3.1) / 0.3);
    opacity(element.querySelector('.p-outro-combined'), finale);
    transform(element.querySelector('.p-outro-final-record'), `rotate(${reduced ? 12 : time * 12}deg)`);
    transform(element.querySelector('.p-outro-final-star'), `rotate(${reduced ? 10 : time * 5}deg) scale(${0.8 + finale * 0.2})`);
    const closed = state.finished ? 1 : smooth((state.time - timing.closeAt) / Math.max(0.1, timing.end - timing.closeAt));
    transform(element.querySelector('.p-outro-left'), `translateX(${reduced ? 0 : -105 * (1 - closed)}%)`);
    transform(element.querySelector('.p-outro-right'), `translateX(${reduced ? 0 : 105 * (1 - closed)}%)`);
    opacity(element.querySelector('.p-outro-left'), reduced ? closed : 1);
    opacity(element.querySelector('.p-outro-right'), reduced ? closed : 1);
    opacity(element.querySelector('.p-outro-background'), smooth(time / 0.65));
    element.dataset.closed = String(closed === 1); element.dataset.progress = clamp(time / end).toFixed(3);
  }

  function toggle() {
    captureTime();
    if (clipBridge) { phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = !motionPaused; flow.state.playing = !motionPaused; render(performance.now()); showControls(); return; }
    if (!flow.state.started) { action(() => flow.start(), { narrationPlay: true }); return; }
    if (flow.state.act === 2) action(() => flow.toggle(), { transport: true });
    else if (narration?.enabled) {
      const state = narration.getState();
      if (state.playing || state.starting || (starsBridge || finaleBridge || finaleNarrationPending) && !motionPaused) { narration.pause(); phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = true; }
      else if (!state.finished) {
        phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = false;
        if (!finaleNarrationPending && !finaleBridge) { if (!state.key) selectNarration(flow.snapshot()); narration.play(); }
      }
      render(performance.now()); showControls();
    }
    else { phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = !motionPaused; render(performance.now()); }
  }
  function showControls() {
    if (document.fullscreenElement) { controlsUntil = 0; $('p-app').classList.remove('controls-visible'); return; }
    controlsUntil = performance.now() + 3200; $('p-app').classList.add('controls-visible');
  }
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await $('p-app').requestFullscreen(); }
    catch (_) { notify('Use a opção de tela cheia do navegador.'); }
    resize(); showControls();
  }
  function resize() {
    const full = Boolean(document.fullscreenElement), mobile = innerWidth < 850;
    const width = Math.max(160, Math.min(innerWidth - (full ? 0 : 40), (innerHeight - (full ? 0 : mobile ? 200 : 205)) * 16 / 9));
    $('p-shell').style.width = `${width}px`; $('p-shell').style.height = `${width * 9 / 16}px`;
    $('p-stage').style.setProperty('--stage-scale', width / 1920); $('p-app').style.setProperty('--shell-width', `${width}px`);
  }

  function pauseForEditor() {
    const previousAct = flow.state.act;
    captureTime(false); flow.pause(); stopSound();
    narration?.pause();
    phaseBase = previousAct !== flow.state.act && flow.state.act !== 2 ? 3 : phaseTime(); phaseAnchor = performance.now(); motionPaused = true;
    render(performance.now());
  }
  function previewTarget(target = {}) {
    action(() => {
      flow.goAct(target.act ?? 0, { time: target.time || 0, play: false });
      const length = flow.state.act === 1 ? C.manualPages.length : flow.state.act === 3 ? C.finale.pages.length : 1;
      flow.state.page = Math.min(length - 1, Math.max(0, Number(target.page) || 0));
    }, { preview: true });
    if (flow.state.act !== 2) { phaseBase = flow.state.act === 0 ? 4.1 + C.areaWords.length * 1.6 : 3; phaseAnchor = performance.now(); }
    pauseForEditor();
  }

  function bindCopy() {
    const copy = C.copy || {};
    const bindings = {
      introKicker: '.p-intro-copy .p-eyebrow span', introDescription: '.p-intro-description',
      introDisclaimer: '.p-intro-disclaimer span', openingKicker: '.p-opening-tagline',
      openingSubtitle: '.p-opening-footer>span', openingYearCaption: '.p-year span',
      starsKicker: '.p-stars-tagline', starsQuote: '.p-stars-footer>span:first-child',
      starsFooter: '.p-stars-footer>span:last-child', finaleCredit: '.p-finale-bottom>span'
    };
    for (const [key, selector] of Object.entries(bindings)) {
      if (typeof copy[key] === 'string') {
        const element = document.querySelector?.(selector);
        if (element) element.innerHTML = lines(copy[key]);
      }
    }
    const title = document.querySelector?.('.p-intro-copy h1');
    if (title && typeof copy.introTitle === 'string') {
      title.innerHTML = copy.introTitle.split('\n').map((line, index) => index === 1 ? `<em>${esc(line)}</em>` : esc(line)).join('<br>') + '<span>↗</span>';
    }
    const sticker = document.querySelector?.('.p-stars-sticker');
    if (sticker && typeof copy.starsTitle === 'string') sticker.innerHTML = lines(copy.starsTitle) + '<span>✳</span>';
    const brand = document.querySelector?.('.wordmark>span:last-child');
    if (brand) brand.innerHTML = `${esc(C.title.toUpperCase())} <span class="brand-year">${C.year}</span>`;
    const topline = document.querySelector?.('.p-stage-topline>span:first-child');
    if (topline) topline.innerHTML = `${esc(C.title.toUpperCase())} <b>✳</b> ${C.year}`;
    const year = document.querySelector?.('.p-year');
    if (year) year.innerHTML = `${C.year}<span>${esc(copy.openingYearCaption || 'O NOSSO ANO EM CENA.')}</span>`;
    document.querySelectorAll('.vinyl-label b,.p-finale-sleeve>b').forEach(element => { element.textContent = String(C.year); });
    const finaleLabel = document.querySelector?.('.p-finale-vinyl .vinyl-label span');
    const finaleYear = document.querySelector?.('.p-finale-vinyl .vinyl-label b');
    if (finaleLabel) finaleLabel.textContent = '#HITS';
    if (finaleYear) finaleYear.textContent = '2026';
    for (const id of ['p-team-count', 'p-clip-label', 'p-clip-progress']) {
      const element = $(id); if (element) { element.textContent = ''; element.hidden = true; }
    }
    for (const selector of ['.p-stars-meta', '.p-clip-track']) {
      const element = document.querySelector?.(selector); if (element) element.hidden = true;
    }
    $('p-seek').setAttribute('aria-label', `Posição da música ${C.clip.songTitle || ''}`.trim());
    document.querySelectorAll('button[data-act]').forEach((button, index) => {
      const label = button.querySelector('b'); if (label) label.textContent = C.acts[index].title.toUpperCase();
      if (narration?.enabled && index !== 2) { const mode = button.querySelector('small'); if (mode) mode.textContent = 'NARRADO'; }
    });
    if (narration?.enabled) { const note = document.querySelector?.('.p-console-note'); if (note) note.textContent = 'Apresentação automática · Use os controles para pausar ou navegar'; }
    if (typeof document.title === 'string') document.title = `${C.title} — ${C.year}`;
  }

  $('p-start').addEventListener('click', () => action(() => flow.start(), { narrationPlay: true }));
  $('p-prev').addEventListener('click', () => action(() => flow.previous(), { narrationContinue: true }));
  $('p-next').addEventListener('click', () => action(() => flow.next(), { transition: 'advance', narrationContinue: true }));
  $('p-restart').addEventListener('click', () => action(() => flow.restart(), { narrationPlay: true, restart: true }));
  $('p-play').addEventListener('click', toggle);
  $('p-fullscreen').addEventListener('click', fullscreen);
  $('p-mute').addEventListener('click', () => { flow.state.muted = !flow.state.muted; guide.setMuted(flow.state.muted); narration?.setMuted(flow.state.muted); if (track) track.muted = flow.state.muted; render(performance.now()); });
  $('p-seek').addEventListener('input', event => {
    const destination = Number(event.currentTarget.value);
    action(() => flow.seek(destination));
  });
  $('p-seek').addEventListener('pointerdown', () => { seekPointerActive = true; });
  const releaseSeekPointer = () => { seekPointerActive = false; };
  document.addEventListener('pointerup', releaseSeekPointer);
  document.addEventListener('pointercancel', releaseSeekPointer);
  window.addEventListener('blur', releaseSeekPointer);
  $('p-clipskip')?.addEventListener('click', () => action(() => flow.finishClip(), { transition: 'finish', capture: false }));
  const navigateAct = index => action(() => flow.goAct(index, narration?.enabled ? { play: false } : {}));
  document.querySelectorAll('button[data-act]').forEach(button => button.addEventListener('click', () => navigateAct(Number(button.dataset.act))));
  $('p-app').addEventListener('pointermove', showControls, { passive: true });
  $('p-app').addEventListener('pointerdown', showControls, { passive: true });
  $('p-app').addEventListener('focusin', showControls);
  document.addEventListener('keydown', event => {
    if (window.ProposalEditor?.isOpen?.()) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    showControls();
    const hiddenConsoleTarget = document.fullscreenElement && event.target.closest?.('.p-console');
    if (event.target.matches('input,textarea,select,[contenteditable]') && !hiddenConsoleTarget) return;
    if (event.code === 'Space') { if (event.target.matches('button,a') && !hiddenConsoleTarget) return; event.preventDefault(); toggle(); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); action(() => flow.next(), { transition: 'advance', narrationContinue: true }); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); action(() => flow.previous(), { narrationContinue: true }); }
    else if (event.key.toLowerCase() === 'r') action(() => flow.restart(), { narrationPlay: true, restart: true });
    else if (event.key.toLowerCase() === 'f') fullscreen();
    showControls();
  });
  document.addEventListener('visibilitychange', () => {
    seekPointerActive = false;
    if (document.hidden && flow.state.started) {
      captureTime();
      if (flow.state.act === 2) { flow.pause(); stopSound(); }
      narration?.pause();
      if (!motionPaused) { phaseBase = phaseTime(); phaseAnchor = performance.now(); motionPaused = true; }
      notify('Pausado ao sair da aba. Retome quando estiver pronto.');
      render(performance.now());
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const app = $('p-app');
    if (document.fullscreenElement === app) { document.activeElement?.blur?.(); app.setAttribute('tabindex', '-1'); app.focus?.({ preventScroll: true }); }
    resize(); showControls();
  }); window.addEventListener('resize', resize);

  // Diagnóstico público da própria proposta; não contém dados internos.
  window.RHProposal = {
    getState: () => ({ ...flow.snapshot(), motionPaused, startingAudio, audioFailed, narration: narration?.getState() || null, audioSource: track ? 'local' : 'guide', guideRunning: guide.running, activeVoices: guide.nodes.size, performance: { frames, meanFrameMs: frames ? frameMs / frames : 0 } }),
    goAct: navigateAct,
    pause: pauseForEditor,
    goTo: previewTarget,
    seek: time => action(() => flow.seek(time))
  };
  bindCopy();
  $('p-opening').querySelector('.p-area-final').innerHTML = C.areaCombined.map(area => `<span>${esc(area)}</span>`).join('');
  window.ProposalEditor?.init({
    content: C, getState: window.RHProposal.getState, pause: pauseForEditor,
    goTo: previewTarget, media: localMedia,
    apply: async (_draft, options = {}) => {
      try { window.sessionStorage.setItem('proposal-preview', JSON.stringify(options.target || flow.snapshot())); } catch (_) { /* a prévia abre na introdução sem armazenamento */ }
      window.location.reload();
    }
  });
  try {
    const target = window.sessionStorage?.getItem('proposal-preview');
    if (target) { window.sessionStorage.removeItem('proposal-preview'); previewTarget(JSON.parse(target)); }
  } catch (_) { /* projeto salvo permanece acessível pela navegação */ }
  if (track) track.addEventListener('ended', () => {
    const duration = Number.isFinite(track.duration) && track.duration > 0 ? track.duration : C.clip.duration;
    if (flow.state.act === 2 && flow.state.playing && !clipBridge && !startingAudio && !pendingSeek && !track.seeking && track.currentTime >= duration - 0.1 && (typeof track.ended !== 'boolean' || track.ended)) action(() => flow.finishClip(), { transition: 'finish', capture: false });
  });
  resize(); render(performance.now());
  function frame(now) {
    if (!document.hidden) {
      narration?.tick();
      if (flow.state.act === 2 && flow.state.playing) { frames++; frameMs += now - previousFrame; }
      captureTime(); render(now);
    }
    previousFrame = now; requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
