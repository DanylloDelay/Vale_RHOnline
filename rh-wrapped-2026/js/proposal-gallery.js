/* Galeria local: planejamento determinista e movimento pelo tempo do áudio. */
(function (root, factory) {
  'use strict';
  const Gallery = factory();
  if (typeof module === 'object' && module.exports) module.exports = Gallery;
  if (root) root.ProposalGallery = Gallery;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COUNTS = [1, 4, 6, 2, 4, 6, 3, 4, 6, 2, 4, 6];
  const PATTERN = [...COUNTS, ...COUNTS, 4];
  const WEIGHTS = Object.freeze({ hero: 3.8, duet: 3, triptych: 2.8, grid4: 2.6, grid6: 2 });
  const PALETTES = ['blue', 'rose', 'violet', 'petrol'];
  const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));
  const ease = value => 1 - (1 - clamp(value)) ** 3;
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const layoutFor = count => count === 1 ? 'hero' : count === 2 ? 'duet' : count === 3 ? 'triptych' : count === 4 ? 'grid4' : 'grid6';

  function orderedItems(items) {
    if (!Array.isArray(items)) throw new TypeError('A galeria precisa de uma lista de fotos.');
    const ids = new Set();
    const categories = new Map();
    for (const photo of items) {
      if (!photo || typeof photo.id !== 'string' || !photo.id.trim()) throw new TypeError('Cada foto precisa de um id.');
      if (ids.has(photo.id)) throw new TypeError(`Id de foto repetido: ${photo.id}`);
      ids.add(photo.id);
      const category = String(photo.category || 'Outras').normalize('NFC');
      if (!categories.has(category)) categories.set(category, []);
      categories.get(category).push(photo);
    }
    // Cada categoria ocupa toda a linha do tempo, proporcionalmente ao acervo.
    // Assim uma pasta pequena não se esgota nas primeiras cenas.
    const ranked = [];
    for (const [category, photos] of categories) {
      photos.sort((a, b) => compare(a.id, b.id));
      photos.forEach((photo, index) => ranked.push({ photo, category, rank: (index + 0.5) / photos.length }));
    }
    ranked.sort((a, b) => a.rank - b.rank || compare(a.category, b.category) || compare(a.photo.id, b.photo.id));
    return ranked.map(entry => entry.photo);
  }

  function safePosition(value) {
    const text = String(value || '50% 50%').trim();
    const percentages = /^(-?\d+(?:\.\d+)?%)\s*(-?\d+(?:\.\d+)?%)$/.exec(text);
    return percentages ? `${percentages[1]} ${percentages[2]}` : text;
  }

  class ProposalGallery {
    static plan(items, start = 58.6, end = 126) {
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new RangeError('O intervalo da galeria é inválido.');
      const photos = orderedItems(items);
      if (!photos.length) return [];
      const groups = [];
      let offset = 0;
      while (offset < photos.length) {
        const count = Math.min(PATTERN[groups.length % PATTERN.length], photos.length - offset);
        const layout = layoutFor(count);
        groups.push({ layout, photos: photos.slice(offset, offset + count), weight: WEIGHTS[layout] });
        offset += count;
      }
      const totalWeight = groups.reduce((sum, group) => sum + group.weight, 0);
      let weight = 0;
      return groups.map((group, index) => {
        const cueStart = index === 0 ? start : start + (end - start) * weight / totalWeight;
        weight += group.weight;
        const cueEnd = index === groups.length - 1 ? end : start + (end - start) * weight / totalWeight;
        return {
          id: `gallery-${String(index + 1).padStart(2, '0')}`,
          kind: 'gallery',
          start: cueStart,
          end: cueEnd,
          palette: PALETTES[index % PALETTES.length],
          layout: group.layout,
          photoIds: group.photos.map(photo => photo.id),
          kicker: 'NOSSOS REGISTROS',
          title: ''
        };
      });
    }

    constructor({ container, photos, localMedia, escape, reduced = false } = {}) {
      if (!container || !container.ownerDocument) throw new TypeError('O contêiner da galeria não está disponível.');
      this.container = container;
      this.document = container.ownerDocument;
      this.photos = orderedItems(Array.isArray(photos) ? photos : photos && photos.items);
      this.photoById = new Map(this.photos.map(photo => [photo.id, photo]));
      this.photoOrder = new Map(this.photos.map((photo, index) => [photo.id, index]));
      this.localMedia = typeof localMedia === 'function' ? localMedia : value => typeof value === 'string' && /^assets\/[a-z0-9_./ -]+$/i.test(value) && !value.includes('..') ? value : '';
      // Texto é inserido por textContent; o helper recebido fica disponível sem HTML interpolado.
      this.escape = escape;
      this.reduced = Boolean(reduced);
      this.root = null;
      this.current = null;
      this.previous = null;
      this.key = '';
      this.lastTime = null;
      this.preloads = new Map();
      this._prefetch(this.photos.slice(0, 12));
    }

    _prefetch(photos) {
      for (const photo of photos) {
        if (this.preloads.has(photo.id)) continue;
        const source = this.localMedia(photo.image);
        if (!source) continue;
        const image = this.document.createElement('img');
        image.decoding = 'async';
        image.loading = 'eager';
        image.src = source;
        this.preloads.set(photo.id, image);
      }
      while (this.preloads.size > 12) this.preloads.delete(this.preloads.keys().next().value);
    }

    _prefetchAfter(cue) {
      const last = Math.max(...cue.photoIds.map(id => this.photoOrder.get(id) ?? -1));
      this._prefetch(this.photos.slice(last + 1, last + 7));
    }

    _ensureRoot() {
      if (this.root && this.root.parentNode === this.container) return;
      this._removeLayer(this.current);
      this._removeLayer(this.previous);
      this.current = this.previous = null;
      this.key = '';
      this.root = this.document.createElement('div');
      this.root.className = 'p-gallery-stage';
      this.container.replaceChildren(this.root);
    }

    _removeLayer(layer) {
      if (!layer) return;
      for (const frame of layer.frames) {
        frame.image.onload = null;
        frame.image.onerror = null;
        frame.blur.onload = null;
        frame.blur.onerror = null;
      }
      layer.element.remove();
    }

    _classifyFrames(layer) {
      const counts = { portrait: 0, landscape: 0 };
      for (const frame of layer.frames) {
        const loaded = frame.image.naturalWidth > 0 && frame.image.naturalHeight > 0;
        const width = loaded ? frame.image.naturalWidth : frame.photo?.width;
        const height = loaded ? frame.image.naturalHeight : frame.photo?.height;
        const orientation = width > 0 && height > width * 1.1 ? 'portrait' : 'landscape';
        frame.figure.dataset.orientation = orientation;
        frame.figure.dataset.orientationIndex = String(counts[orientation]++);
      }
      layer.element.dataset.portraitCount = String(counts.portrait);
    }

    _makeLayer(cue) {
      const element = this.document.createElement('div');
      const layout = Object.hasOwn(WEIGHTS, cue.layout) ? cue.layout : layoutFor(cue.photoIds.length);
      element.className = `p-gallery-layer p-gallery-layout--${layout}`;
      element.dataset.galleryCue = cue.id;
      // A mesma cena conserva a composição ao pausar ou buscar no áudio.
      element.dataset.variant = String([...String(cue.id)].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3);
      const ids = cue.photoIds.length ? cue.photoIds : [''];
      const layer = { element, frames: [], pending: ids.length, ready: false };

      ids.forEach((id, index) => {
        const photo = this.photoById.get(id);
        const caption = photo && typeof photo.caption === 'string' ? photo.caption.trim() : '';
        const figure = this.document.createElement('figure');
        figure.className = `p-gallery-frame p-gallery-frame--${index + 1}${caption ? ' has-caption' : ''}`;
        figure.dataset.photoId = id;
        figure.setAttribute('aria-busy', 'true');
        const media = this.document.createElement('div');
        media.className = 'p-gallery-media';

        const blur = this.document.createElement('img');
        blur.className = 'p-gallery-blur';
        blur.alt = '';
        blur.setAttribute('aria-hidden', 'true');
        blur.decoding = 'async';
        blur.loading = 'eager';

        const image = this.preloads.get(id) || this.document.createElement('img');
        this.preloads.delete(id);
        image.className = 'p-gallery-photo';
        image.alt = caption || 'Registro fotográfico';
        image.decoding = 'async';
        image.loading = 'eager';
        image.draggable = false;
        image.style.objectFit = photo && photo.fit === 'contain' ? 'contain' : 'cover';
        image.style.objectPosition = safePosition(photo && photo.position);
        if (!image.style.objectPosition) image.style.objectPosition = '50% 50%';

        const missing = this.document.createElement('div');
        missing.className = 'p-gallery-missing';
        missing.hidden = true;
        missing.setAttribute('role', 'img');
        missing.setAttribute('aria-label', 'Foto indisponível');
        const mark = this.document.createElement('span');
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = '⊕';
        const message = this.document.createElement('b');
        message.textContent = 'Foto indisponível';
        missing.append(mark, message);

        let settled = false;
        const ready = failed => {
          if (settled) return;
          settled = true;
          figure.setAttribute('aria-busy', 'false');
          if (failed) {
            image.hidden = true;
            blur.hidden = true;
            missing.hidden = false;
            figure.classList.add('is-missing');
          }
          layer.pending--;
          layer.ready = layer.pending === 0;
          // Cada foto corrige seu enquadramento assim que chega; uma mídia lenta
          // não prende a orientação nem a entrada das demais fotografias.
          if (layer.frames.length === ids.length) this._classifyFrames(layer);
        };
        image.onload = () => ready(false);
        image.onerror = () => ready(true);
        blur.onerror = () => { blur.hidden = true; };
        const source = photo ? this.localMedia(photo.image) : '';
        if (source) {
          if (image.getAttribute('src') !== source) image.src = source;
          blur.src = source;
          if (image.complete) ready(!image.naturalWidth);
        } else ready(true);

        media.append(blur, image, missing);
        figure.append(media);
        if (caption) {
          const text = this.document.createElement('figcaption');
          text.className = 'p-gallery-caption';
          text.textContent = caption;
          figure.append(text);
        }
        element.append(figure);
        layer.frames.push({ figure, image, blur, index, photo });
      });
      this._classifyFrames(layer);
      return layer;
    }

    render(cue, time) {
      if (!cue || cue.kind !== 'gallery' || !Array.isArray(cue.photoIds)) return false;
      this._ensureRoot();
      const position = Number.isFinite(time) ? time : cue.start;
      const jumped = this.lastTime !== null && (position < this.lastTime - 0.05 || position > this.lastTime + 0.6);
      this.lastTime = position;
      if (jumped && this.previous) {
        this._removeLayer(this.previous);
        this.previous = null;
      }
      const key = `${cue.id}|${cue.layout}|${cue.photoIds.join('|')}`;
      if (key !== this.key) {
        // Conservar somente a cena imediatamente anterior, mesmo parcialmente
        // carregada. Recuperar uma camada mais antiga exibiria registros remotos.
        const retain = jumped ? null : this.current;
        if (this.current && this.current !== retain) this._removeLayer(this.current);
        if (this.previous && this.previous !== retain) this._removeLayer(this.previous);
        this.previous = retain;
        if (this.previous) {
          this.previous.element.style.opacity = '1';
          this.previous.element.setAttribute('aria-hidden', 'true');
        }
        this.current = this._makeLayer(cue);
        this.root.append(this.current.element);
        this.key = key;
        this._prefetchAfter(cue);
      }

      const u = Math.max(0, position - cue.start);
      const crossfade = this.reduced ? 1 : ease(u / 0.42);
      // A dissolução pertence ao relógio do áudio, sem barreira coletiva de carga.
      // Quadros pendentes mostram seu fundo; falhas usam a contingência individual.
      this.current.element.style.opacity = this.previous ? String(crossfade) : '1';
      if (this.previous) {
        this.previous.element.style.opacity = String(1 - crossfade);
        if (crossfade >= 1) {
          this._removeLayer(this.previous);
          this.previous = null;
        }
      }
      for (const frame of this.current.frames) {
        if (this.reduced) {
          frame.figure.style.setProperty('--motion-x', '0px');
          frame.figure.style.setProperty('--motion-y', '0px');
          frame.figure.style.setProperty('--motion-rotate', '0deg');
          frame.figure.style.setProperty('--motion-scale', '1');
          continue;
        }
        const index = frame.index;
        const arrival = ease((u - index * 0.045) / 0.72);
        const direction = index % 2 ? 1 : -1;
        const x = direction * (1 - arrival) * 22 + Math.sin(u * 0.34 + index * 0.8) * 2.6;
        const y = (1 - arrival) * 20 + Math.sin(u * 0.38 + index * 0.7) * 2.3;
        const angle = direction * (1 - arrival) * 1.4 + Math.sin(u * 0.3 + index) * 0.18;
        const scale = 0.976 + arrival * 0.024 + Math.sin(u * 0.44 + index * 0.73) * 0.003;
        frame.figure.style.setProperty('--motion-x', `${x.toFixed(3)}px`);
        frame.figure.style.setProperty('--motion-y', `${y.toFixed(3)}px`);
        frame.figure.style.setProperty('--motion-rotate', `${angle.toFixed(3)}deg`);
        frame.figure.style.setProperty('--motion-scale', scale.toFixed(5));
      }
      return true;
    }

    clear() {
      this._removeLayer(this.current);
      this._removeLayer(this.previous);
      if (this.root) this.root.remove();
      this.root = this.current = this.previous = null;
      this.key = '';
      this.lastTime = null;
    }
  }

  return ProposalGallery;
});
