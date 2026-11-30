/* Medição local da legenda. O transporte continua sendo o único relógio. */
(function (root) {
  'use strict';
  const states = new WeakMap();
  const MIN_WIDTH = 540, MAX_WIDTH = 820, RIGHT_GUTTER = 70;
  let context;
  const number = value => Number.parseFloat(value) || 0;
  function styleOf(element) {
    const view = element?.ownerDocument?.defaultView || root;
    return element && typeof view.getComputedStyle === 'function' ? view.getComputedStyle(element) : {};
  }
  function measure(element, text) {
    if (!element || !text) return 0;
    if (!context) {
      try { context = (element.ownerDocument || root.document)?.createElement('canvas').getContext('2d'); }
      catch (_) { /* Sem canvas, a largura-base conserva a quebra natural. */ }
    }
    if (!context) return 0;
    const style = styleOf(element);
    context.font = `${style.fontStyle || 'normal'} ${style.fontWeight || '400'} ${style.fontSize || '22px'} ${style.fontFamily || 'Arial'}`;
    const line = String(text).replace(/\s+/g, ' ').trim();
    return context.measureText(line).width + Math.max(0, [...line].length - 1) * number(style.letterSpacing);
  }
  function update(card, options = {}) {
    if (!card?.style?.setProperty) return MIN_WIDTH;
    const previous = states.get(card) || { visible: false, width: MIN_WIDTH };
    const visible = options.visible ?? !card.hidden;
    const captionElement = card.querySelector('#p-narrator-caption');
    const caption = String(options.caption ?? captionElement?.textContent ?? '');
    const nameElement = card.querySelector('#p-narrator-name');
    const name = nameElement?.textContent || '';
    const role = card.querySelector('#p-narrator-status')?.textContent || '';
    if (!visible) {
      states.set(card, { ...previous, visible: false });
      return previous.width;
    }
    if (previous.visible && previous.caption === caption && previous.name === name && previous.role === role && !options.remeasure) return previous.width;
    if (!previous.visible) card.dataset.cardEntry = card.closest?.('.is-paused') ? 'still' : 'fade';
    // Uma pausa breve entre frases não faz a credencial contrair e expandir.
    if (!caption.trim() && previous.visible && previous.name === name && previous.role === role) {
      states.set(card, { ...previous, caption, visible: true });
      return previous.width;
    }
    const cardStyle = styleOf(card);
    const horizontal = number(cardStyle.paddingLeft) + number(cardStyle.paddingRight) + number(cardStyle.borderLeftWidth) + number(cardStyle.borderRightWidth);
    const header = card.querySelector('.p-narrator-header');
    const avatar = card.querySelector('.p-narrator-avatar');
    const headerInset = number(styleOf(avatar).width) + number(styleOf(header).columnGap || styleOf(header).gap);
    const captionWidth = measure(captionElement, caption) + horizontal + 18;
    const nameWidth = measure(nameElement, name) + horizontal + headerInset + 12;
    const stage = card.closest?.('#p-stage') || card.parentElement;
    // clientWidth é anterior ao scale do palco16:9; o retângulo visual não é.
    const stageWidth = stage?.clientWidth || 1920;
    const maximum = Math.min(MAX_WIDTH, Math.max(280, stageWidth - RIGHT_GUTTER * 2));
    const minimum = Math.min(MIN_WIDTH, maximum);
    const width = Math.min(maximum, Math.max(minimum, Math.ceil(captionWidth), Math.ceil(nameWidth)));
    if (width !== previous.width || !states.has(card)) card.style.setProperty('--narrator-width', width + 'px');
    states.set(card, { caption, name, role, visible: true, width });
    return width;
  }
  const api = { update };
  root.ProposalNarratorCard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
