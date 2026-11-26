/* RH Wrapped — visual editor. Local drafts; persistence and exports use WrappedProject. */
(() => {
  'use strict';
  if (window.WrappedEditor) return;

  const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
  const SAVED_MESSAGE = 'Rascunho salvo neste navegador. Use Atualizar link público para preparar a publicação no GitHub.';
  const PUBLIC_UPLOAD_URL = 'https://github.com/DanylloDelay/Vale_RHOnline/upload/main/rh-wrapped-2026';
  const TABS = [
    ['general', 'Geral', '01'], ['people', 'Participantes', '02'], ['hits', 'Hits', '03'],
    ['partners', 'Parcerias', '04'], ['memories', 'Registros', '05'],
    ['backstage', 'Bastidores', '06'], ['copy', 'Textos dos atos', '07']
  ];
  const COPY_GROUPS = [
    ['Abertura', '00:00–00:20', [
      ['openingKicker', 'Chamada da abertura'], ['openingSubtitle', 'Frase de abertura']
    ]],
    ['Estrelas', '00:20–00:55', [
      ['starsKicker', 'Chamada das estrelas'], ['starsTitle', 'Título da cena'],
      ['starsQuote', 'Frase sobre as pessoas'], ['starsFooter', 'Frase de fechamento da cena']
    ]],
    ['Hits', '00:55–02:25', [['hitsKicker', 'Chamada dos hits'], ['hitsTitle', 'Título da cena']]],
    ['Feats', '02:25–03:10', [
      ['featsKicker', 'Chamada das parcerias'], ['featsTitle', 'Título da cena'],
      ['featsSubtitle', 'Frase de apoio'], ['featsResult', 'Resultado das parcerias']
    ]],
    ['Registros', '03:10–03:55', [
      ['memoriesKicker', 'Chamada dos registros'], ['memoriesTitle', 'Título da cena'],
      ['memoriesSubtitle', 'Frase sobre as memórias']
    ]],
    ['Bastidores', '03:55–04:40', [
      ['backstageKicker', 'Chamada dos bastidores'], ['backstageTitle', 'Título da cena'],
      ['backstageQuote', 'Frase de introdução aos bastidores']
    ]],
    ['Encerramento', '04:40–05:00', [
      ['finaleKicker', 'Chamada do encerramento'], ['closingQuote', 'Mensagem final'],
      ['closingTitle', 'Frase dos próximos hits'], ['closingCredit', 'Crédito do álbum']
    ]]
  ];
  const LISTS = {
    people: { label: 'Participantes', singular: 'Participante', max: 24, intro: 'Os nomes, os rostos e os talentos do nosso line-up.', add: 'Adicionar participante' },
    hits: { label: 'Hits', singular: 'Hit', max: 8, intro: 'Destaque as entregas que merecem entrar no repeat. Os 90 segundos são divididos entre os hits.', add: 'Adicionar hit' },
    partners: { label: 'Parcerias', singular: 'Área parceira', max: 2, intro: 'Duas áreas, um resultado em conjunto. As duas posições da cena são preservadas.' },
    memories: { label: 'Registros', singular: 'Registro', max: 24, intro: 'Encontros, ações e momentos com contexto. As imagens aparecem na ordem desta lista.', add: 'Adicionar registro' },
    backstage: { label: 'Bastidores', singular: 'Bastidor', max: 6, intro: 'Conte os desafios e os aprendizados com leveza e respeito, sem expor pessoas.', add: 'Adicionar bastidor' }
  };
  let dialog, panel, status, dirtyLabel, applyButton, promptBox, tabsElement, importInput;
  let draft = null, dirty = false, busy = false, activeTab = 'general', previouslyFocused = null, serial = 0;
  let promptActive = false, promptReturnFocus = null, openRequest = 0;
  let publicationOpen = false, publicationState = 'idle';
  const clone = value => typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  const api = () => {
    if (!window.WrappedProject) throw new Error('O editor ainda não carregou. Recarregue a página e tente novamente.');
    return window.WrappedProject;
  };
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, className, action) => {
    const node = el('button', className, label);
    node.type = 'button';
    if (action) node.addEventListener('click', action);
    return node;
  };
  function announce(message, error = false) {
    status.textContent = message;
    status.classList.toggle('we-status-error', error);
  }
  function updateControls() {
    if (!dialog) return;
    dialog.setAttribute('aria-busy', String(busy));
    dialog.querySelectorAll('[data-we-action]').forEach(node => {
      node.disabled = busy || promptActive || node.dataset.weUnavailable === 'true';
    });
    panel.inert = busy || promptActive;
    tabsElement.inert = busy || promptActive;
    applyButton.disabled = busy || promptActive || !dirty;
    dirtyLabel.textContent = dirty ? 'RASCUNHO NÃO APLICADO' : 'PROJETO ATUALIZADO';
    dirtyLabel.classList.toggle('we-dirty', dirty);
  }
  function changed() {
    dirty = true;
    invalidatePublication();
    updateControls();
    announce('Seu rascunho está pronto para aplicar. A apresentação ainda usa a versão salva.');
  }
  function savedMessage() {
    const storage = api().getStorageInfo?.();
    return storage?.persistent === false
      ? storage.message + ' Exporte o projeto para guardar uma cópia; Atualizar link público prepara a publicação no GitHub.'
      : SAVED_MESSAGE;
  }
  function announceStorage(prefix = '') {
    announce(prefix + savedMessage(), api().getStorageInfo?.()?.persistent === false);
  }
  function invalidatePublication() {
    if (publicationState !== 'ready') return;
    publicationState = 'stale';
    const note = panel?.querySelector('.we-publication-status');
    if (note) {
      note.textContent = 'Há alterações mais recentes. Prepare um novo index.html antes de enviar ao GitHub.';
      note.dataset.state = 'stale';
    }
  }
  function actionButton(label, className, action) {
    const node = button(label, className, action);
    node.dataset.weAction = 'true';
    return node;
  }
  function field(label, value, onChange, options = {}) {
    const wrapper = el('div', 'we-field' + (options.wide ? ' we-field-wide' : ''));
    const id = `we-input-${++serial}`;
    const labelNode = el('label', 'we-label', label);
    labelNode.htmlFor = id;
    const control = el(options.multiline ? 'textarea' : 'input', 'we-input');
    control.id = id;
    control.value = value ?? '';
    if (options.multiline) control.rows = options.rows || 3;
    else control.type = options.type || 'text';
    control.autocomplete = 'off';
    if (options.maxLength) control.maxLength = options.maxLength;
    if (options.required) control.required = true;
    for (const key of ['min', 'max', 'step']) if (options[key] !== undefined) control[key] = String(options[key]);
    if (options.placeholder) control.placeholder = options.placeholder;
    control.addEventListener('input', () => {
      const next = options.type === 'number' ? (control.value === '' ? '' : Number(control.value)) : control.value;
      onChange(next);
      changed();
    });
    wrapper.append(labelNode, control);
    if (options.hint) {
      const hint = el('p', 'we-field-hint', options.hint);
      hint.id = `${id}-hint`;
      control.setAttribute('aria-describedby', hint.id);
      wrapper.append(hint);
    }
    return wrapper;
  }
  function sectionHeader(title, description, count) {
    const header = el('div', 'we-section-head');
    const text = el('div');
    text.append(el('p', 'we-eyebrow', 'CELEBRAR QUEM SOMOS'), el('h2', '', title), el('p', 'we-section-description', description));
    header.append(text);
    if (count) header.append(el('span', 'we-count', count));
    panel.append(header);
  }
  function makeCard(title, index, subtitle) {
    const card = el('section', 'we-card');
    const header = el('div', 'we-card-head');
    const heading = el('div', 'we-card-heading');
    heading.append(el('span', 'we-card-number', String(index + 1).padStart(2, '0')));
    const text = el('div');
    text.append(el('h3', 'we-card-title', title));
    if (subtitle) text.append(el('span', 'we-card-subtitle', subtitle));
    heading.append(text);
    header.append(heading);
    card.append(header);
    return { card, header };
  }
  function safeImage(value) {
    const source = String(value || '');
    if (/^assets\/[a-z0-9_./-]+$/i.test(source) && !source.includes('..')) return window.WRAPPED_ASSETS?.[source] || source;
    if (/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(source)) return source;
    return window.WRAPPED_ASSETS?.['assets/art/fallback.svg'] || 'assets/art/fallback.svg';
  }
  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem. Tente selecionar o arquivo novamente.'));
      reader.onabort = () => reject(new Error('A leitura da imagem foi interrompida.'));
      reader.readAsDataURL(file);
    });
  }
  async function compressImage(file) {
    if (!file || !file.size) throw new Error('Selecione uma imagem que não esteja vazia.');
    if (file.size > MAX_IMAGE_BYTES) throw new Error('Esta imagem ultrapassa 12 MB. Escolha uma cópia menor do arquivo.');
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (file.type && !allowed.includes(file.type.toLowerCase())) throw new Error('Use JPG, PNG ou WebP. Arquivos SVG não são aceitos para upload.');
    const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte);
    const webp = String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
    if (!jpeg && !png && !webp) throw new Error('O arquivo não parece ser uma imagem JPG, PNG ou WebP válida.');
    const source = await readFile(file);
    const image = new Image();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('A imagem demorou demais para abrir. Tente uma cópia menor.')), 20000);
      image.onload = () => { clearTimeout(timer); resolve(); };
      image.onerror = () => { clearTimeout(timer); reject(new Error('Esta imagem não pôde ser aberta. Selecione outro arquivo JPG, PNG ou WebP.')); };
      image.src = source;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('A imagem não tem dimensões válidas.');
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('O navegador não conseguiu preparar a imagem.');
    // JPEG flattens transparent PNG/WebP onto the neutral paper used in the show.
    context.fillStyle = '#f2f2df';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', 0.85);
    canvas.width = canvas.height = 1;
    if (!result.startsWith('data:image/jpeg;base64,')) throw new Error('A imagem não pôde ser preparada neste navegador.');
    return result;
  }
  async function operation(task, progress) {
    if (busy) return false;
    dismissPrompt();
    busy = true;
    updateControls();
    if (progress) announce(progress);
    try { await task(); return true; }
    catch (error) { announce(error?.message || 'Não foi possível concluir. Seu rascunho foi preservado.', true); return false; }
    finally { busy = false; updateControls(); }
  }
  function imagePicker(item, label, portrait = false) {
    const picker = el('div', 'we-image-picker' + (portrait ? ' we-image-portrait' : ''));
    const frame = el('div', 'we-image-frame');
    const preview = el('img');
    preview.src = safeImage(item.image);
    preview.alt = label;
    preview.addEventListener('error', () => {
      const fallback = window.WRAPPED_ASSETS?.['assets/art/fallback.svg'] || 'assets/art/fallback.svg';
      if (preview.getAttribute('src') !== fallback) preview.src = fallback;
    });
    frame.append(preview);
    const meta = el('div', 'we-image-meta');
    const file = el('input');
    file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; file.hidden = true;
    file.setAttribute('aria-label', `Selecionar ${label.toLowerCase()}`);
    const upload = actionButton('↑ Escolher imagem', 'we-button we-button-small', () => file.click());
    const state = el('span', 'we-image-state', 'JPG, PNG ou WebP · até 12 MB');
    file.addEventListener('change', async () => {
      const selected = file.files?.[0];
      file.value = '';
      if (!selected) return;
      await operation(async () => {
        const data = await compressImage(selected);
        item.image = data;
        preview.src = data;
        state.textContent = `${selected.name} · pronta para aplicar`;
        changed();
        announce('Imagem pronta no rascunho. Aplique as alterações para vê-la na apresentação. O arquivo original foi preservado.');
      }, 'Preparando uma cópia leve da imagem…');
    });
    meta.append(upload, file, state, el('p', 'we-field-hint', 'A cópia da apresentação é reduzida para até 1.600 px. Seu arquivo original fica preservado.'));
    picker.append(frame, meta);
    return picker;
  }
  function renderGeneral() {
    sectionHeader('O seu ano, a sua história.', 'Defina a capa e a identificação da apresentação. Os sete atos e os cinco minutos são preservados.');
    if (publicationOpen) renderPublication();
    const { card } = makeCard('Identidade da retrospectiva', 0);
    const grid = el('div', 'we-fields');
    grid.append(
      field('Título do álbum', draft.title, value => { draft.title = value; }, { multiline: true, rows: 2, required: true, maxLength: 70, hint: 'Ex.: Celebrar quem somos. Use Enter para uma quebra de linha.', wide: true }),
      field('Ano', draft.year, value => { draft.year = value; }, { type: 'number', min: 2000, max: 2100, step: 1, required: true }),
      field('Subtítulo da capa', draft.subtitle, value => { draft.subtitle = value; }, { multiline: true, maxLength: 120, rows: 2 })
    );
    card.append(grid);
    panel.append(card);
    const areas = makeCard('Nomes das três áreas', 1).card;
    areas.append(el('p', 'we-card-description', 'Use a grafia aprovada. Enquanto o nome oficial estiver pendente, mantenha a identificação provisória.'));
    const areaFields = el('div', 'we-fields we-three-columns');
    draft.areaNames = Array.isArray(draft.areaNames) ? draft.areaNames : ['RH MATRICIAL', 'PROJETOS', 'RH ONLINE'];
    for (let i = 0; i < 3; i++) areaFields.append(field(`Área ${i + 1}`, draft.areaNames[i], value => { draft.areaNames[i] = value; }, { required: true, maxLength: 60 }));
    areas.append(areaFields); panel.append(areas);
    const mode = makeCard('Identificação do conteúdo', 2).card;
    const label = el('label', 'we-toggle');
    const checkbox = el('input'); checkbox.type = 'checkbox'; checkbox.checked = draft.demoMode !== false;
    const text = el('span');
    text.append(el('strong', '', 'Esta versão usa conteúdo fictício de demonstração'), el('small', '', 'Desmarque ao começar a substituir os exemplos. O conteúdo continuará identificado como sujeito à validação.'));
    const badge = el('div', 'we-demo-badge');
    const updateBadge = () => { badge.textContent = checkbox.checked ? 'PRÉVIA CRIATIVA · CONTEÚDO FICTÍCIO' : 'PRÉVIA EM EDIÇÃO · CONTEÚDO A VALIDAR'; };
    checkbox.addEventListener('change', () => { draft.demoMode = checkbox.checked; updateBadge(); changed(); });
    label.append(checkbox, text); mode.append(label, badge); updateBadge(); panel.append(mode);
  }
  function defaultItem(key) {
    if (key === 'people') return { name: 'Novo integrante', role: 'Cargo ou equipe a validar', image: 'assets/photos/portrait-01.svg' };
    if (key === 'hits') return { title: 'Nova entrega', subtitle: 'Descrição e resultado a validar.', value: 0, unit: 'unidade a validar', impact: 'CONECTAR', color: '#56e0cc', image: 'assets/art/album-01.svg' };
    if (key === 'memories') return { caption: 'Novo registro · legenda a validar', image: 'assets/photos/memory-01.svg' };
    return { title: 'Um novo aprendizado.', text: 'Descreva o desafio e o aprendizado sem expor pessoas.' };
  }
  function renderList(key) {
    const config = LISTS[key], items = draft[key];
    sectionHeader(config.label, config.intro, `${items.length} / ${config.max}`);
    items.forEach((item, index) => {
      const title = item.name || item.title || item.caption || `${config.singular} ${index + 1}`;
      const { card, header } = makeCard(title, index, config.singular);
      card.dataset.weItem = String(index);
      const controls = el('div', 'we-card-actions');
      if (key !== 'partners') {
        for (const [step, icon, direction] of [[-1, '↑', 'acima'], [1, '↓', 'abaixo']]) {
          const move = actionButton(icon, 'we-icon-button', () => {
            [items[index], items[index + step]] = [items[index + step], items[index]];
            changed(); renderPanel(); focusItem(index + step);
          });
          move.setAttribute('aria-label', `Mover ${config.singular.toLowerCase()} ${index + 1} para ${direction}`);
          move.title = move.getAttribute('aria-label');
          move.dataset.weUnavailable = String(index + step < 0 || index + step >= items.length);
          controls.append(move);
        }
        const remove = actionButton('Remover', 'we-button we-button-small we-button-remove', () => {
          items.splice(index, 1); changed(); renderPanel(); focusItem(Math.max(0, index - 1));
        });
        remove.setAttribute('aria-label', `Remover ${config.singular.toLowerCase()} ${index + 1}`);
        remove.dataset.weUnavailable = String(items.length <= 1);
        remove.title = items.length <= 1 ? 'Mantenha pelo menos um item nesta cena.' : 'Remove este item do rascunho. A versão salva permanece até você aplicar.';
        controls.append(remove);
      }
      header.append(controls);
      const body = el('div', item.image !== undefined ? 'we-card-body we-card-with-image' : 'we-card-body');
      if (item.image !== undefined) body.append(imagePicker(item, `${config.singular} ${index + 1}`, key === 'people'));
      const fields = el('div', 'we-fields');
      const titleUpdater = (property, value) => {
        item[property] = value;
        card.querySelector('.we-card-title').textContent = value || `${config.singular} ${index + 1}`;
      };
      if (key === 'people') fields.append(
        field('Nome de exibição', item.name, value => titleUpdater('name', value), { required: true, maxLength: 80, wide: true }),
        field('Cargo ou equipe', item.role, value => { item.role = value; }, { maxLength: 120, wide: true })
      );
      if (key === 'hits') fields.append(
        field('Título da entrega', item.title, value => titleUpdater('title', value), { required: true, maxLength: 90, wide: true }),
        field('Descrição e resultado', item.subtitle, value => { item.subtitle = value; }, { multiline: true, maxLength: 350, wide: true }),
        field('Número', item.value, value => { item.value = value; }, { type: 'number', min: 0, max: 1e9, step: 'any', required: true }),
        field('Unidade', item.unit, value => { item.unit = value; }, { maxLength: 80, hint: 'Ex.: ações realizadas, pessoas ou %' }),
        field('Palavra de impacto', item.impact, value => { item.impact = value; }, { maxLength: 60, wide: true, hint: 'Ex.: CONECTAR, TRANSFORMAR, APROXIMAR' })
      );
      if (key === 'partners') fields.append(
        field('Nome da área', item.name, value => titleUpdater('name', value), { required: true, maxLength: 90, wide: true }),
        field('Resultado em conjunto', item.description, value => { item.description = value; }, { multiline: true, maxLength: 350, wide: true })
      );
      if (key === 'memories') fields.append(field('Legenda do registro', item.caption, value => titleUpdater('caption', value), { multiline: true, maxLength: 160, wide: true, hint: 'Conte o que acontece e quando. Uma legenda curta funciona melhor no telão.' }));
      if (key === 'backstage') fields.append(
        field('Título do aprendizado', item.title, value => titleUpdater('title', value), { required: true, maxLength: 90, wide: true }),
        field('Desafio e aprendizado', item.text, value => { item.text = value; }, { multiline: true, maxLength: 350, wide: true })
      );
      body.append(fields); card.append(body); panel.append(card);
    });
    if (config.add) {
      const add = actionButton(`+ ${config.add}`, 'we-add-button', () => {
        if (items.length >= config.max) return;
        items.push(defaultItem(key)); changed(); renderPanel(); focusItem(items.length - 1);
      });
      add.dataset.weUnavailable = String(items.length >= config.max);
      if (items.length >= config.max) add.textContent = `Limite de ${config.max} ${config.label.toLowerCase()} atingido`;
      panel.append(add);
    }
    if (key === 'hits') panel.append(el('p', 'we-bottom-note', 'Use números validados, com unidade e período claros na descrição. Para percentuais, informe a base de comparação.'));
  }
  function renderCopy() {
    sectionHeader('Cada ato, com a sua voz.', 'A sequência e a duração dos sete atos permanecem fixas. Use Enter para dividir títulos e frases em linhas. Textos curtos ganham força no telão.');
    draft.copy = draft.copy || {};
    COPY_GROUPS.forEach(([title, time, fields], index) => {
      const { card } = makeCard(title, index, time);
      const grid = el('div', 'we-fields');
      fields.forEach(([key, label]) => grid.append(field(label, draft.copy[key], value => { draft.copy[key] = value; }, {
        multiline: true, maxLength: 350,
        rows: key === 'closingQuote' ? 5 : 2, wide: key === 'closingQuote'
      })));
      card.append(grid); panel.append(card);
    });
  }
  function renderPanel() {
    if (!draft) return;
    panel.replaceChildren();
    panel.setAttribute('aria-labelledby', `we-tab-${activeTab}`);
    tabsElement.querySelectorAll('[role="tab"]').forEach(tab => {
      const selected = tab.dataset.weTab === activeTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    if (activeTab === 'general') renderGeneral();
    else if (activeTab === 'copy') renderCopy();
    else renderList(activeTab);
    updateControls();
  }
  function focusItem(index) {
    const target = panel.querySelector(`[data-we-item="${index}"] input:not([type="file"]), [data-we-item="${index}"] textarea`);
    target?.focus();
  }
  function dismissPrompt() {
    if (!promptBox) return;
    promptActive = false;
    promptBox.hidden = true;
    promptBox.replaceChildren();
    updateControls();
  }
  function ask(title, message, actions, cancelText = 'Continuar editando') {
    if (busy) return;
    promptReturnFocus = document.activeElement;
    promptActive = true;
    promptBox.replaceChildren();
    promptBox.hidden = false;
    const copy = el('div');
    copy.append(el('strong', '', title), el('p', '', message));
    const buttons = el('div', 'we-prompt-actions');
    const cancel = button(cancelText, 'we-button', () => {
      dismissPrompt();
      if (promptReturnFocus?.isConnected) promptReturnFocus.focus();
    });
    buttons.append(cancel);
    actions.forEach(action => buttons.append(button(action.label, `we-button ${action.danger ? 'we-button-danger' : 'we-button-primary'}`, () => {
      dismissPrompt(); action.run();
    })));
    promptBox.append(copy, buttons);
    updateControls();
    cancel.focus();
  }
  function closeNow() {
    openRequest++;
    dismissPrompt();
    dialog.close();
    draft = null; dirty = false;
    const focus = previouslyFocused?.isConnected ? previouslyFocused : document.getElementById('edit');
    focus?.focus();
  }
  function requestClose() {
    if (!dialog?.open) return;
    if (busy) { announce('Aguarde a operação terminar para fechar o editor.'); return; }
    if (promptActive) { dismissPrompt(); return; }
    if (dirty) ask('Fechar sem aplicar?', 'O rascunho será descartado. A versão já salva da apresentação será preservada.', [
      { label: 'Descartar rascunho e fechar', danger: true, run: closeNow }
    ]);
    else closeNow();
  }
  function loadApplied() {
    invalidatePublication();
    draft = clone(api().get()); dirty = false;
    renderPanel();
  }
  function validateVisible() {
    const invalid = panel.querySelector('input:invalid,textarea:invalid');
    if (!invalid) return true;
    invalid.reportValidity(); invalid.focus();
    announce('Confira o campo destacado antes de aplicar.', true);
    return false;
  }
  async function saveIntoProject() {
    await api().save(clone(draft));
    loadApplied();
  }
  function applyDraft() {
    if (!dirty || !validateVisible()) return;
    operation(async () => { await saveIntoProject(); announceStorage(); }, 'Aplicando as alterações à apresentação…');
  }
  function exportVersion(kind, saveFirst = false) {
    if (saveFirst && !validateVisible()) return;
    operation(async () => {
      if (saveFirst) await saveIntoProject();
      if (kind === 'presentation') await api().exportPresentation();
      else await api().exportProject();
      announce(kind === 'presentation' ? 'Apresentação HTML preparada para download. Para atualizar a prévia para todos, use Atualizar link público.' : 'Projeto preparado para download. Guarde esse arquivo para continuar a edição em outro computador.');
    }, kind === 'presentation' ? 'Preparando a apresentação HTML para download…' : 'Preparando o projeto para download…');
  }
  function requestExport(kind) {
    if (!dirty) { exportVersion(kind); return; }
    ask('Há alterações no rascunho.', 'Você pode aplicá-las antes de exportar ou baixar somente a versão já salva.', [
      { label: 'Exportar versão salva', run: () => exportVersion(kind) },
      { label: 'Aplicar e exportar', run: () => exportVersion(kind, true) }
    ]);
  }
  function renderPublication() {
    const card = el('section', 'we-publication');
    card.setAttribute('aria-labelledby', 'we-publication-title');
    const head = el('div', 'we-publication-head');
    const title = el('h3', '', 'Atualize a prévia para todos');
    title.id = 'we-publication-title'; title.tabIndex = -1;
    const collapse = actionButton('Recolher', 'we-text-button', () => {
      publicationOpen = false; renderPanel(); document.getElementById('we-publish-button')?.focus();
    });
    collapse.setAttribute('aria-label', 'Recolher instruções de atualização do link público');
    head.append(title, collapse);
    const note = el('p', 'we-publication-status');
    note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite'); note.dataset.state = publicationState;
    note.textContent = publicationState === 'ready'
      ? 'index.html preparado para download. Ainda não publicado.'
      : publicationState === 'preparing' ? 'Preparando o arquivo atualizado…'
      : publicationState === 'error' ? 'O arquivo ainda não foi preparado. Tente baixar novamente.'
      : publicationState === 'stale' ? 'Há alterações mais recentes. Prepare um novo index.html antes de enviar ao GitHub.'
      : 'Prepare o arquivo e depois confirme o envio no GitHub.';
    const steps = el('ol', 'we-publication-steps');
    const downloadStep = el('li');
    downloadStep.append(el('strong', '', 'Baixe o arquivo atualizado'), el('p', '', 'Use o arquivo chamado index.html gerado por este editor. Se o navegador acrescentar um número ao nome, renomeie para index.html antes de enviar.'));
    downloadStep.append(actionButton(publicationState === 'ready' ? '↓ Baixar index.html novamente' : '↓ Preparar e baixar index.html', 'we-button we-button-small', requestPublication));
    const githubStep = el('li');
    githubStep.append(el('strong', '', 'Abra o envio no GitHub'), el('p', '', 'Entre com uma conta GitHub que tenha permissão para alterar este repositório.'));
    const link = el('a', 'we-button we-button-small we-github-link', 'Abrir GitHub para enviar ↗');
    link.href = PUBLIC_UPLOAD_URL; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Abrir página de envio do GitHub em uma nova aba');
    githubStep.append(link);
    const commitStep = el('li');
    commitStep.append(el('strong', '', 'Envie e confirme a atualização'), el('p', '', 'Arraste o index.html para a página do GitHub. Confira o arquivo e confirme em Commit changes. Depois aguarde o GitHub Pages concluir a publicação.'));
    steps.append(downloadStep, githubStep, commitStep);
    card.append(head, note, steps, el('p', 'we-publication-note', 'Somente a confirmação do envio no GitHub atualiza o link público. Baixar o arquivo prepara essa atualização; o editor não faz upload nem abre o GitHub automaticamente.'));
    panel.append(card);
  }
  function downloadPublicHtml(blob) {
    if (!(blob instanceof Blob) || !/^text\/html(?:;|$)/i.test(blob.type) || !blob.size) throw new Error('Não foi possível preparar um HTML válido. Seu projeto foi preservado.');
    if (blob.size > 25 * 1024 * 1024) throw new Error('O arquivo excede 25 MB para envio pelo site do GitHub. Reduza a quantidade ou o tamanho das fotos e prepare novamente. Seu projeto foi preservado.');
    if (typeof URL.createObjectURL !== 'function') throw new Error('Este navegador não permite baixar o arquivo. Use um navegador desktop atualizado.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'index.html'; link.hidden = true;
    document.body.append(link);
    try { link.click(); }
    finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  }
  async function preparePublication(saveFirst = false) {
    if (busy || (saveFirst && !validateVisible())) return;
    publicationOpen = true; publicationState = 'preparing'; activeTab = 'general';
    renderPanel(); panel.scrollTop = 0;
    const completed = await operation(async () => {
      if (saveFirst) await saveIntoProject();
      if (!window.WrappedExportBundle || typeof window.WrappedExportBundle.build !== 'function') throw new Error('O preparador da publicação ainda não carregou. Recarregue a página e tente novamente.');
      const blob = await window.WrappedExportBundle.build(api().get());
      downloadPublicHtml(blob);
      publicationState = 'ready'; renderPanel();
      announce('index.html preparado para download. Ainda não publicado: abra o GitHub e confirme o envio em Commit changes.');
    }, 'Preparando index.html para atualizar o link público…');
    if (!completed) { publicationState = 'error'; renderPanel(); }
    else panel.querySelector('#we-publication-title')?.focus();
  }
  function requestPublication() {
    if (busy) return;
    if (!dirty) { preparePublication(); return; }
    ask('Aplicar o rascunho antes de preparar a publicação?', 'O arquivo para atualizar o link deve conter a versão que você quer mostrar a todos. Escolha aplicar as alterações ou usar somente a versão já salva.', [
      { label: 'Usar versão salva', run: () => preparePublication() },
      { label: 'Aplicar e preparar', run: () => preparePublication(true) }
    ]);
  }
  function importFile(file) {
    const proceed = () => operation(async () => {
      await api().importProject(file);
      loadApplied();
      announceStorage('Projeto importado e aplicado. ');
    }, 'Verificando e importando o projeto…');
    if (dirty) ask('Importar outro projeto?', 'A importação substituirá o projeto salvo e o rascunho deste navegador. Exporte o projeto atual primeiro se quiser guardar uma cópia.', [
      { label: 'Importar e substituir', danger: true, run: proceed }
    ]);
    else ask('Importar e substituir o projeto?', 'O projeto escolhido será aplicado neste navegador. A apresentação publicada no link continuará igual.', [
      { label: 'Importar projeto', run: proceed }
    ], 'Cancelar importação');
  }
  function restorePreview() {
    ask('Restaurar a prévia fictícia?', 'O projeto salvo e o rascunho deste navegador serão substituídos pelos exemplos originais. Exporte o projeto atual antes se quiser guardar uma cópia. Os arquivos do computador não serão alterados.', [
      { label: 'Restaurar prévia fictícia', danger: true, run: () => operation(async () => {
        await api().reset(); loadApplied(); announceStorage('Prévia fictícia restaurada. ');
      }, 'Restaurando a prévia fictícia…') }
    ], 'Manter meu projeto');
  }
  function build() {
    if (dialog) return;
    dialog = el('dialog', 'wrapped-editor');
    dialog.id = 'wrapped-editor';
    dialog.setAttribute('aria-labelledby', 'we-title');
    dialog.setAttribute('aria-describedby', 'we-description');
    const shell = el('div', 'we-shell');
    const header = el('header', 'we-header');
    const identity = el('div', 'we-identity');
    const disc = el('span', 'we-editor-disc'); disc.setAttribute('aria-hidden', 'true');
    const title = el('div');
    title.append(el('p', 'we-eyebrow', 'RH WRAPPED / SEU CONTEÚDO NO PALCO'));
    const heading = el('h1', '', 'Estúdio de edição'); heading.id = 'we-title';
    const description = el('p', 'we-description', 'Edite com calma. Aplique quando estiver pronto.'); description.id = 'we-description';
    title.append(heading, description); identity.append(disc, title);
    const close = actionButton('×', 'we-close', requestClose); close.setAttribute('aria-label', 'Fechar editor'); close.title = 'Fechar (Esc)';
    header.append(identity, close);
    const toolbar = el('div', 'we-toolbar');
    const tools = el('div', 'we-tools');
    importInput = el('input'); importInput.type = 'file'; importInput.accept = '.json,application/json'; importInput.hidden = true;
    importInput.addEventListener('change', () => { const file = importInput.files?.[0]; importInput.value = ''; if (file) importFile(file); });
    tools.append(
      actionButton('↑ Importar projeto', 'we-button we-button-small', () => importInput.click()),
      actionButton('↓ Exportar projeto', 'we-button we-button-small', () => requestExport('project')),
      actionButton('↗ Baixar apresentação HTML', 'we-button we-button-small we-export-presentation', () => requestExport('presentation')),
      importInput
    );
    const publish = actionButton('Atualizar link público', 'we-button we-button-small we-button-primary we-publish-button', requestPublication);
    publish.id = 'we-publish-button'; tools.append(publish);
    toolbar.append(tools, actionButton('Restaurar prévia fictícia', 'we-text-button', restorePreview));
    const body = el('div', 'we-body');
    const sidebar = el('aside', 'we-sidebar');
    tabsElement = el('div', 'we-tabs'); tabsElement.setAttribute('role', 'tablist'); tabsElement.setAttribute('aria-label', 'Seções do editor'); tabsElement.setAttribute('aria-orientation', 'vertical');
    TABS.forEach(([id, label, number]) => {
      const tab = button('', 'we-tab', () => {
        if (busy || promptActive) return;
        activeTab = id; renderPanel(); panel.scrollTop = 0;
      });
      tab.id = `we-tab-${id}`; tab.dataset.weTab = id; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'we-panel');
      tab.append(el('span', 'we-tab-number', number), el('span', '', label), el('span', 'we-tab-arrow', '↗'));
      tabsElement.append(tab);
    });
    sidebar.append(tabsElement, el('div', 'we-sidebar-note', 'SETE ATOS.\nCINCO MINUTOS.\nFEITO DE GENTE.'));
    panel = el('div', 'we-panel'); panel.id = 'we-panel'; panel.setAttribute('role', 'tabpanel'); panel.tabIndex = 0;
    body.append(sidebar, panel);
    promptBox = el('div', 'we-prompt'); promptBox.hidden = true; promptBox.setAttribute('role', 'alert');
    const footer = el('footer', 'we-footer');
    const messages = el('div', 'we-footer-copy');
    dirtyLabel = el('span', 'we-save-state', 'PROJETO ATUALIZADO');
    status = el('p', 'we-status', 'Aplique o rascunho para salvar neste navegador. Atualizar link público prepara a publicação para todos.');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.setAttribute('aria-atomic', 'true');
    messages.append(dirtyLabel, status);
    const footerActions = el('div', 'we-footer-actions');
    applyButton = actionButton('Aplicar alterações', 'we-button we-button-primary we-apply', applyDraft);
    footerActions.append(actionButton('Ver apresentação', 'we-button', requestClose), applyButton);
    footer.append(messages, footerActions);
    shell.append(header, toolbar, body, promptBox, footer); dialog.append(shell); (document.getElementById('app') || document.body).append(dialog);
    dialog.addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
    dialog.addEventListener('click', event => { if (event.target === dialog) requestClose(); });
    document.addEventListener('click', event => {
      const edit = event.target.closest?.('#edit');
      if (edit) { event.preventDefault(); open(); }
    });
    document.addEventListener('keydown', event => {
      if (dialog.open) {
        // Capture prevents Space/arrows/Esc from reaching the presentation transport.
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); requestClose(); }
        else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!promptActive) applyDraft(); }
        else if (event.target.getAttribute?.('role') === 'tab' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          if (busy || promptActive) return;
          const tabs = [...tabsElement.children], current = tabs.indexOf(event.target);
          const step = ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 1;
          const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + step + tabs.length) % tabs.length;
          tabs[index].click(); tabs[index].focus();
        }
        return;
      }
      const input = event.target.closest?.('input,textarea,select,[contenteditable="true"]');
      if (!event.altKey && !event.ctrlKey && !event.metaKey && !input && event.key.toLowerCase() === 'e') {
        event.preventDefault(); open();
      }
    }, true);
    document.addEventListener('wrapped:content-changed', () => {
      if (!dialog.open || busy) return;
      invalidatePublication();
      if (dirty) announce('A versão aplicada foi atualizada. Seu rascunho foi preservado; aplicar substituirá essa versão.');
      else { loadApplied(); announceStorage(); }
    });
  }
  async function open() {
    if (!dialog) build();
    if (dialog.open) return;
    previouslyFocused = document.activeElement;
    window.RHWrapped?.pause?.();
    const request = ++openRequest;
    dialog.showModal();
    busy = true; updateControls(); announce('Abrindo o projeto deste navegador…');
    try {
      await api().ready();
      if (request !== openRequest || !dialog.open) return;
      loadApplied();
      announceStorage();
    } catch (error) { announce(error?.message || 'Não foi possível carregar o projeto.', true); }
    finally {
      busy = false; updateControls();
      if (dialog.open) tabsElement.querySelector('[aria-selected="true"]')?.focus();
    }
  }
  window.WrappedEditor = { open, close: requestClose };
  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build, { once: true });
})();
