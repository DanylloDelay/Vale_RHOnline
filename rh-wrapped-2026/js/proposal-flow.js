/* Estado da proposta de quatro atos. Independente de DOM, áudio e rede. */
(function (root) {
  'use strict';
  const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, finite(value)));

  class ProposalFlow {
    constructor(content) {
      if (!content || content.acts?.map(act => act.mode).join(',') !== 'manual,manual,auto,manual') {
        throw new Error('A proposta exige quatro atos: manual, manual, automático, manual.');
      }
      if (!content.manualPages?.length || !content.clip?.cues?.length || !(content.clip.duration > 0)) {
        throw new Error('Páginas manuais e roteiro do clipe são obrigatórios.');
      }
      let end = 0;
      for (const cue of content.clip.cues) {
        if (cue.start !== end || !(cue.end > cue.start)) throw new Error('Os trechos do clipe devem ser contínuos.');
        end = cue.end;
      }
      if (end !== content.clip.duration) throw new Error('Os trechos devem cobrir toda a duração do clipe.');
      this.content = content;
      this.state = { started: false, act: 0, page: 0, time: 0, playing: false, muted: false };
    }

    snapshot() { return { ...this.state, mode: this.content.acts[this.state.act].mode, cue: this.cueAt(this.state.time) }; }

    cueAt(time) {
      const cues = this.content.clip.cues;
      return Math.max(0, cues.findIndex(cue => time >= cue.start && time < cue.end) < 0
        ? (time >= this.content.clip.duration ? cues.length - 1 : 0)
        : cues.findIndex(cue => time >= cue.start && time < cue.end));
    }

    start() { this.state.started = true; return this.goAct(0); }

    goAct(index, options = {}) {
      this.state.started = true;
      this.state.act = clamp(index, 0, 3) | 0;
      this.state.page = 0;
      this.state.time = this.state.act === 2 ? clamp(options.time || 0, 0, this.content.clip.duration) : 0;
      this.state.playing = this.state.act === 2 && options.play !== false;
      return this.snapshot();
    }

    next() {
      const s = this.state;
      if (!s.started) return this.start();
      if (s.act === 0) return this.goAct(1);
      if (s.act === 1) {
        if (s.page < this.content.manualPages.length - 1) s.page++;
        else return this.goAct(2);
      } else if (s.act === 2) {
        const nextCue = this.content.clip.cues[this.cueAt(s.time) + 1];
        if (nextCue) s.time = nextCue.start;
        else return this.finishClip();
      } else {
        s.page = Math.min((this.content.finale?.pages?.length || 1) - 1, s.page + 1);
      }
      return this.snapshot();
    }

    previous() {
      const s = this.state;
      if (!s.started) return this.snapshot();
      if (s.act === 1 && s.page > 0) s.page--;
      else if (s.act === 1) return this.goAct(0);
      else if (s.act === 2) {
        const cue = this.cueAt(s.time);
        if (cue > 0) s.time = this.content.clip.cues[cue - 1].start;
        else {
          this.goAct(1);
          s.page = this.content.manualPages.length - 1;
        }
      } else if (s.act === 3 && s.page > 0) s.page--;
      else if (s.act === 3) return this.goAct(2, { time: this.content.clip.cues.at(-1).start, play: false });
      return this.snapshot();
    }

    seek(time) {
      if (this.state.act !== 2) return this.snapshot();
      this.state.time = clamp(time, 0, this.content.clip.duration);
      if (this.state.time >= this.content.clip.duration) return this.finishClip();
      return this.snapshot();
    }

    setTime(time) {
      if (this.state.act === 2 && this.state.playing) return this.seek(time);
      return this.snapshot();
    }

    toggle() {
      if (!this.state.started) return this.start();
      if (this.state.act === 2) this.state.playing = !this.state.playing;
      return this.snapshot();
    }

    pause() { this.state.playing = false; return this.snapshot(); }

    finishClip() {
      this.goAct(3);
      this.state.time = this.content.clip.duration;
      return this.snapshot();
    }

    restart() { const muted = this.state.muted; this.start(); this.state.muted = muted; return this.snapshot(); }
  }
  root.ProposalFlow = ProposalFlow;
  if (typeof module !== 'undefined' && module.exports) module.exports = ProposalFlow;
})(typeof window !== 'undefined' ? window : globalThis);
