/* Relógio de legendas: recebe segundos do áudio, sem temporizadores próprios. */
(function (root) {
  'use strict';
  const clean = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const emphasis = new Set(['gente', 'construir', 'pessoas', 'negocio', 'negocios', 'ritmo', 'projeto', 'projetos', 'futuro', 'talento', 'sucessao', 'diversidade', 'lideranca', 'conexao', 'time', 'transformacao', 'transformando', 'gg', 'juntos', 'colabora', 'colaborando']);

  class ProposalLyrics {
    constructor(lines = []) {
      let previousEnd = 0;
      this.lines = lines.map((line, index) => {
        if (!Number.isFinite(line.start) || !Number.isFinite(line.end) || line.start < previousEnd || line.end <= line.start || !line.text) {
          throw new Error(`Legenda ${index + 1}: texto e intervalo válido em ordem são obrigatórios.`);
        }
        previousEnd = line.end;
        const words = line.words || [];
        let wordEnd = line.start;
        words.forEach((word, wordIndex) => {
          if (!word.text || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.start < wordEnd - 0.001 || word.end <= word.start || word.start < line.start - 0.001 || word.end > line.end + 0.001) {
            throw new Error(`Legenda ${index + 1}, palavra ${wordIndex + 1}: intervalo inválido.`);
          }
          wordEnd = word.end;
        });
        return { ...line, words };
      });
    }

    at(time) {
      if (!Number.isFinite(time)) return null;
      // Busca binária: cada chamada também atende saltos para trás e reinícios.
      let low = 0, high = this.lines.length - 1, index = -1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (this.lines[mid].start <= time) { index = mid; low = mid + 1; }
        else high = mid - 1;
      }
      const line = this.lines[index];
      if (!line || time >= line.end) return null;
      return { index, line, words: line.words, wordIndex: line.words.findIndex(word => time >= word.start && time < word.end) };
    }

    static keywords(text) { return emphasis.has(clean(text)); }
  }
  root.ProposalLyrics = ProposalLyrics;
  if (typeof module !== 'undefined' && module.exports) module.exports = ProposalLyrics;
})(typeof window !== 'undefined' ? window : globalThis);
