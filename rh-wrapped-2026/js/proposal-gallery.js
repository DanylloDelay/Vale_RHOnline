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

    _makeLayer(cue) {
      const element = this.document.createElement('div');
      const layout = Object.hasOwn(WEIGHTS, cue.layout) ? cue.layout : layoutFor(cue.photoIds.length);
      element.className = `p-gallery-layer p-gallery-layout--${layout}`;
      element.dataset.galleryCue = cue.id;
      const ids = cue.photoIds.length ? cue.photoIds : [''];
      const layer = { element, frames: [], pending: ids.length, ready: false };

      ids.forEach((id, index) => {
        const photo = this.photoById.get(id);
        const caption = photo && typeof photo.caption === 'string' ? photo.caption.trim() : '';
        const figure = this.document.createElement('figure');
        figure.className = `p-gallery-frame p-gallery-frame--${index + 1}${caption ? ' has-caption' : ''}`;
        figure.dataset.photoId = id;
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
        image.style.objectFit = photo && photo.fit === 'cover' ? 'cover' : 'contain';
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
          if (failed) {
            image.hidden = true;
            blur.hidden = true;
            missing.hidden = false;
            figure.classList.add('is-missing');
          }
          layer.pending--;
          layer.ready = layer.pending === 0;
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
        layer.frames.push({ figure, image, blur, index });
      });
      return layer;
    }

    render(cue, time) {
      if (!cue || cue.kind !== 'gallery' || !Array.isArray(cue.photoIds)) return false;
      this._ensureRoot();
      const key = `${cue.id}|${cue.layout}|${cue.photoIds.join('|')}`;
      if (key !== this.key) {
        const retain = this.current && this.current.ready ? this.current : this.previous || this.current;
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

      const u = Math.max(0, (Number.isFinite(time) ? time : cue.start) - cue.start);
      const arrival = this.reduced ? 1 : ease(u / 0.9);
      const crossfade = this.reduced ? 1 : ease(u / 0.42);
      // A camada anterior continua opaca por baixo; a fotografia nunca sai para o vazio.
      this.current.element.style.opacity = this.previous ? (this.current.ready ? String(0.08 + crossfade * 0.92) : '0') : '1';
      if (this.current.ready && crossfade >= 1 && this.previous) {
        this._removeLayer(this.previous);
        this.previous = null;
      }
      for (const frame of this.current.frames) {
        if (this.reduced) {
          frame.figure.style.transform = 'none';
          continue;
        }
        const index = frame.index;
        const base = this.current.frames.length === 1 ? -0.18 : [-0.32, 0.42, -0.28, 0.36, -0.3, 0.34][index % 6];
        const x = Math.sin(u * 0.26 + index * 0.8) * 1.2;
        const y = (1 - arrival) * 2 + Math.sin(u * 0.32 + index * 0.7) * 1.1;
        const angle = base + Math.sin(u * 0.25 + index) * 0.06;
        const scale = 0.994 + arrival * 0.006 + Math.sin(u * 0.48 + index * 0.73) * 0.0012;
        frame.figure.style.transform = `translate3d(${x.toFixed(3)}px,${y.toFixed(3)}px,0) rotate(${angle.toFixed(3)}deg) scale(${scale.toFixed(5)})`;
      }
      return true;
    }

    clear() {
      this._removeLayer(this.current);
      this._removeLayer(this.previous);
      if (this.root) this.root.remove();
      this.root = this.current = this.previous = null;
      this.key = '';
    }
  }

  return ProposalGallery;
});
