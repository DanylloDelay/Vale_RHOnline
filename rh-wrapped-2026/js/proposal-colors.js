/* Paleta adicional: acompanha o palco existente sem comandar seu transporte. */
(async () => {
  'use strict';
  if (window.ProposalWorkspace?.ready) await window.ProposalWorkspace.ready;
  const stage = document.getElementById('p-stage');
  const app = document.getElementById('p-app');
  const intro = document.getElementById('p-intro');
  const toggle = document.getElementById('p-color-mode');
  const map = window.PROPOSAL_COLORS;
  const show = window.PROPOSAL_CONTENT;
  if (!stage || !app || !intro || !toggle || !map || !show) return;
  const valid = new Set(['petrol', 'rose', 'violet', 'blue']);
  let enabled = true;

  function paletteForScene() {
    const presentation = show.presentation || {};
    if (!intro.hidden) return presentation.introPalette || map.intro;
    const act = stage.dataset.act;
    const page = Number(stage.dataset.page) || 0;
    if (act === 'opening') return presentation.openingPalette || map.opening;
    if (act === 'stars') return presentation.starsPalettes?.[page % presentation.starsPalettes.length] || map.stars[page % map.stars.length];
    if (act === 'finale') return presentation.finalePalettes?.[page % presentation.finalePalettes.length] || map.finale[page % map.finale.length];
    if (act === 'clip') {
      const time = Number(stage.dataset.clipTime) || 0;
      const cue = show.clip.cues.find(item => time >= item.start && time < item.end) || show.clip.cues.at(-1);
      return cue.palette || map.clip[cue.id];
    }
    return 'petrol';
  }

  function updatePalette() {
    const choice = paletteForScene();
    const palette = valid.has(choice) ? choice : 'petrol';
    if (stage.dataset.palette !== palette) stage.dataset.palette = palette;
    const colors = enabled && show.colors?.[palette];
    for (const [field, variable] of Object.entries({ bg: '--show-bg', accent: '--show-accent', text: '--show-fg' })) {
      if (colors && /^#[0-9a-f]{6}$/i.test(colors[field])) stage.style.setProperty(variable, colors[field]);
      else stage.style.removeProperty(variable);
    }
  }

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    app.classList.toggle('p-color-variant', enabled);
    app.dataset.colorMode = enabled ? 'festival' : 'original';
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'CORES FESTIVAL ↔ VERDE' : 'VERDE ORIGINAL ↔ CORES';
    toggle.setAttribute('aria-label', enabled ? 'Comparar com a paleta verde original' : 'Retomar a paleta festival');
    updatePalette();
  });

  const observer = new MutationObserver(updatePalette);
  observer.observe(stage, { attributes: true, attributeFilter: ['data-act', 'data-page', 'data-clip-time'] });
  observer.observe(intro, { attributes: true, attributeFilter: ['hidden'] });
  app.dataset.colorMode = 'festival';
  updatePalette();
})();
