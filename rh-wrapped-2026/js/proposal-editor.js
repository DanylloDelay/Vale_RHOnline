/* Edição local da proposta. O palco só recebe alterações após Salvar e aplicar. */
(() => {
  'use strict';
  if (window.ProposalEditor) return;
  const PALETTES = {
    petrol: { bg: '#082d32', accent: '#e4ef77', text: '#f6f2e7' },
    rose: { bg: '#8d153f', accent: '#fff19a', text: '#fff3e9' },
    violet: { bg: '#351169', accent: '#effb91', text: '#fff4ff' },
    blue: { bg: '#082f7b', accent: '#f2ef8a', text: '#f1f7ff' }
  };
  const COPY = {
    introKicker: ['Chamada inicial', 'UM ANO. MUITAS HISTÓRIAS.'],
    introTitle: ['Título inicial', 'Celebrar\nquem\nsomos'],
    introDescription: ['Frase inicial', 'Nossa história.\nEm ritmo de grande show.'],
    introDisclaimer: ['Aviso da proposta', 'Música, letra, grandes números e 100 fotos recebidos. Nomes e retratos a completar.'],
    openingKicker: ['Chamada da abertura', 'O SHOW COMEÇA AQUI'],
    openingSubtitle: ['Rodapé da abertura', 'GENTE. ENCONTROS. ENTREGAS.'],
    openingYearCaption: ['Frase junto ao ano', 'O NOSSO ANO EM CENA.'],
    starsKicker: ['Chamada do time', 'QUEM FAZ ACONTECER'],
    starsTitle: ['Texto do adesivo', 'NOSSO\nGRANDE\nSHOW.'],
    starsQuote: ['Frase sobre o time', 'Todo grande espetáculo precisa de grandes artistas.'],
    starsFooter: ['Assinatura do time', 'CELEBRAR QUEM SOMOS'],
    finaleCredit: ['Assinatura final', 'RH Matriciais, Projetos & RH Online 2026']
  };
  const TABS = [['general', 'Projeto'], ['opening', '01 · Abertura'], ['people', '02 · Nossas estrelas'], ['clip', '03 · Cenas do clipe'], ['photos', 'Biblioteca de fotos'], ['audio', 'Música e letra'], ['finale', '04 · Encerramento'], ['colors', 'Paletas'], ['advanced', 'JSON avançado']];
  let options, dialog, panel, navigation, status, dirtyLabel, saveButton, previouslyFocused;
  let draft, dirty = false, busy = false, active = 'general', selectedCue = 0, selectedPerson = 0, selectedPhoto = 0, selectedLine = 0, selectedFinale = 0;
  let serial = 0, advancedText = '', advancedDirty = false;
  let confirmation, confirmationResolve = null, confirmationFocus = null;
  const ws = () => window.ProposalWorkspace;
  const clone = value => ws().clone(value);
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const uid = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  const round = value => Math.round(value * 1000) / 1000;
  const imageURL = value => (options.media || ws().resolveMedia)(value) || '';
  function announce(message, error = false) { status.textContent = message; status.classList.toggle('pe-error', error); }
  function update() {
    if (!dialog) return;
    dirtyLabel.textContent = dirty ? 'RASCUNHO NÃO SALVO' : 'VERSÃO SALVA';
    dirtyLabel.classList.toggle('pe-dirty', dirty);
    saveButton.disabled = busy;
    dialog.setAttribute('aria-busy', String(busy));
    panel.inert = busy; navigation.inert = busy;
    dialog.querySelectorAll('[data-pe-operation]').forEach(button => { button.disabled = busy; });
  }
  function changed() { dirty = true; update(); }
  function finishConfirmation(approved) {
    if (!confirmationResolve) return;
    const resolve = confirmationResolve; confirmationResolve = null;
    confirmation.remove(); confirmation = null;
    dialog.querySelectorAll('.pe-header,.pe-body,.pe-footer').forEach(node => { node.inert = false; });
    update(); confirmationFocus?.focus(); resolve(approved);
  }
  function confirmAction(message) {
    if (confirmationResolve) return Promise.resolve(false);
    confirmationFocus = document.activeElement;
    return new Promise(resolve => {
      confirmationResolve = resolve;
      confirmation = el('div', 'pe-confirm'); confirmation.setAttribute('role', 'alertdialog'); confirmation.setAttribute('aria-modal', 'true'); confirmation.setAttribute('aria-label', 'Confirmar alteração');
      const box = el('div', 'pe-confirm-box'); box.append(el('p', 'pe-eyebrow', 'ANTES DE CONTINUAR'), el('h2', '', 'Confirmar alteração'), el('p', 'pe-confirm-message', message));
      const actions = el('div', 'pe-actions'), back = button('Voltar', () => finishConfirmation(false));
      actions.append(back, button('Confirmar', () => finishConfirmation(true), 'pe-primary')); box.append(actions); confirmation.append(box);
      dialog.querySelectorAll('.pe-header,.pe-body,.pe-footer').forEach(node => { node.inert = true; });
      dialog.append(confirmation); back.focus();
      confirmation.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finishConfirmation(false); } });
    });
  }
  function button(label, action, className = '') {
    const node = el('button', 'pe-button ' + className, label); node.type = 'button';
    node.addEventListener('click', action); return node;
  }
  async function operation(action) {
    if (busy) return;
    busy = true; update();
    try { await action(); } catch (error) { announce(error.message || String(error), true); }
    finally { busy = false; update(); }
  }
  function field(label, value, write, settings = {}) {
    const wrapper = el('div', 'pe-field' + (settings.wide ? ' pe-wide' : ''));
    const name = el('label', '', label), input = el(settings.multiline ? 'textarea' : 'input', 'pe-input');
    input.id = 'pe-field-' + (++serial); name.htmlFor = input.id; input.value = value ?? '';
    if (settings.multiline) input.rows = settings.rows || 3;
    else { input.type = settings.type || 'text'; if (input.type === 'number') input.step = settings.step || '0.001'; }
    if (settings.disabled) input.disabled = true;
    if (settings.min != null) input.min = settings.min;
    if (settings.max != null) input.max = settings.max;
    if (settings.placeholder) input.placeholder = settings.placeholder;
    input.addEventListener('input', () => { write(settings.type === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value); changed(); });
    wrapper.append(name, input);
    if (settings.hint) wrapper.append(el('small', 'pe-hint', settings.hint));
    return wrapper;
  }
  function select(label, value, values, write) {
    const wrapper = el('div', 'pe-field'), name = el('label', '', label), input = el('select', 'pe-input');
    input.id = 'pe-field-' + (++serial); name.htmlFor = input.id;
    values.forEach(item => { const option = el('option', '', typeof item === 'string' ? item : item.label); option.value = typeof item === 'string' ? item : item.value; input.append(option); });
    input.value = value;
    input.addEventListener('change', () => { write(input.value); changed(); }); wrapper.append(name, input); return wrapper;
  }
  function heading(title, description) { panel.append(el('p', 'pe-eyebrow', 'CELEBRAR QUEM SOMOS · EDIÇÃO LOCAL'), el('h2', '', title), el('p', 'pe-description', description)); }
  function card(title, description) {
    const section = el('section', 'pe-card'); section.append(el('h3', '', title));
    if (description) section.append(el('p', 'pe-hint', description)); panel.append(section); return section;
  }
  function grid(parent, ...children) { const node = el('div', 'pe-grid'); node.append(...children); parent.append(node); return node; }
  function copyFields(parent, keys) {
    keys.forEach(key => parent.append(field(COPY[key][0], draft.copy?.[key] ?? COPY[key][1], value => { (draft.copy ||= {})[key] = value; }, { multiline: true })));
  }
  function paletteSelect(parent, value, write, label = 'Paleta da cena') {
    parent.append(select(label, value || 'petrol', Object.keys({ ...PALETTES, ...(draft.colors || {}) }), write));
  }
  function fileInput(label, accept, callback, multiple = false) {
    const wrapper = el('div', 'pe-upload'), name = el('label', '', label), input = el('input', 'pe-file');
    input.id = 'pe-file-' + (++serial); input.type = 'file'; input.accept = accept; input.multiple = multiple; name.htmlFor = input.id;
    input.addEventListener('change', () => { const files = Array.from(input.files || []); if (files.length) operation(() => callback(files)); input.value = ''; }); wrapper.append(name, input); return wrapper;
  }
  function mediaField(parent, object, key, label, kind) {
    parent.append(field(label + ' — caminho local', object[key] || '', value => { object[key] = value || null; }, { hint: 'Use assets/... ou o botão de importar. Arquivos externos não são carregados.' }));
    const source = imageURL(object[key]);
    if (source) { const preview = el(kind === 'audio' ? 'audio' : 'img', 'pe-media-preview'); preview.src = source; if (kind === 'audio') { preview.controls = true; preview.preload = 'metadata'; } else { preview.alt = label; preview.loading = 'lazy'; } parent.append(preview); }
    if (kind === 'image') {
      const galleryImage = draft.clip.photos.includes(object);
      grid(parent,
        select('Enquadramento', object.fit || (galleryImage ? 'cover' : 'contain'), [{ value: 'cover', label: 'Preencher o quadro (pode cortar)' }, { value: 'contain', label: 'Imagem inteira (sem cortar)' }], value => { object.fit = value; }),
        select('Posição da imagem', object.position || '50% 50%', [{ value: '50% 50%', label: 'Centro' }, { value: '50% 25%', label: 'Centro alto' }, { value: '50% 0%', label: 'Parte superior' }, { value: '50% 100%', label: 'Parte inferior' }, { value: '0% 50%', label: 'Esquerda' }, { value: '100% 50%', label: 'Direita' }], value => { object.position = value; }));
    }
    parent.append(fileInput(kind === 'audio' ? 'Importar outro áudio' : 'Trocar por imagem do computador', kind === 'audio' ? 'audio/*,.mp3,.wav,.m4a,.ogg,.flac' : 'image/jpeg,image/png,image/webp,image/gif', async files => {
      const media = await ws().addMedia(files[0], { kind }); object[key] = media.token; changed(); render();
      announce(media.name + ' adicionado ao rascunho. Salve e aplique para usar no palco.');
    }));
  }
  function target() {
    const state = options.getState?.() || { act: 0, page: 0, time: 0 };
    if (active === 'opening') return { act: 0, page: 0, time: 0 };
    if (active === 'people') return { act: 1, page: Math.max(0, draft.manualPages.findIndex(page => page.peopleIds.includes(draft.people[selectedPerson]?.id))), time: 0 };
    if (active === 'clip') {
      const cue = draft.clip.cues[selectedCue];
      return { act: 2, page: 0, time: cue ? cue.start + Math.min(1.1, (cue.end - cue.start) / 2) : 0 };
    }
    if (active === 'finale') return { act: 3, page: selectedFinale, time: 0 };
    return { act: state.act, page: state.page, time: state.time };
  }
  function previewButton(parent, requested) {
    parent.append(button('Ver esta cena salva', async () => { const destination = requested || target(); if (await close()) options.goTo?.(destination); }, 'pe-secondary'));
    parent.append(el('p', 'pe-hint', 'A prévia usa a versão salva. Para visualizar o rascunho, escolha Salvar e aplicar.'));
  }
  function general() {
    heading('Seu projeto', 'Edite por ato ou por cena. A apresentação permanece pausada enquanto o painel estiver aberto.');
    const section = card('Informações gerais');
    grid(section, field('Título do projeto', draft.title, value => { draft.title = value; }), field('Ano', draft.year, value => { draft.year = value; }, { type: 'number', step: 1 }));
    section.append(field('Status / descrição da versão', draft.status, value => { draft.status = value; }), field('Observação de duração', draft.durationNote, value => { draft.durationNote = value; }, { multiline: true }));
    const titles = card('Nome dos quatro atos', 'Os modos manual, manual, automático e manual são preservados.');
    draft.acts.forEach((act, index) => titles.append(field((index + 1) + ' · ' + (act.mode === 'auto' ? 'automático' : 'manual'), act.title, value => { act.title = value; })));
    const copy = card('Textos da tela inicial'); copyFields(copy, ['introKicker', 'introTitle', 'introDescription', 'introDisclaimer']);
    const info = ws().getStorageInfo(); panel.append(el('p', 'pe-storage', info.message));
  }
  function opening() {
    heading('01 · Abertura', 'Nomes que entram no palco, composição conjunta e frases de apoio. Uma linha representa um nome.');
    const section = card('Apresentação das áreas');
    grid(section,
      field('Sequência de nomes', draft.areaWords.join('\n'), value => { draft.areaWords = value.split(/\r?\n/).map(item => item.trim()).filter(Boolean); }, { multiline: true, rows: 5 }),
      field('Nomes reunidos ao final', draft.areaCombined.join('\n'), value => { draft.areaCombined = value.split(/\r?\n/).map(item => item.trim()).filter(Boolean); }, { multiline: true, rows: 5 }));
    copyFields(section, ['openingKicker', 'openingSubtitle', 'openingYearCaption']);
    paletteSelect(section, draft.presentation?.openingPalette || 'violet', value => { (draft.presentation ||= {}).openingPalette = value; }); previewButton(section);
  }
  function rebuildPeople() {
    draft.people.forEach((person, index) => { person.slot = index + 1; });
    draft.manualPages = [];
    const size = draft.presentation?.peoplePerPage || 6;
    for (const team of draft.teams) {
      const people = draft.people.filter(person => person.group === team.id); team.count = people.length;
      for (let index = 0; index < people.length; index += size) draft.manualPages.push({ id: team.id + '-' + (index / size + 1), teamId: team.id, peopleIds: people.slice(index, index + size).map(person => person.id) });
    }
  }
  function move(array, index, direction) { const destination = index + direction; if (destination < 0 || destination >= array.length) return index; [array[index], array[destination]] = [array[destination], array[index]]; changed(); return destination; }
  function people() {
    heading('02 · Nossas estrelas', 'Nome, retrato e equipe de cada pessoa. A divisão em páginas acompanha a ordem de cada equipe.');
    const teams = card('Equipes e organização');
    draft.teams.forEach(team => teams.append(field('Nome da equipe · ' + team.count + ' pessoas', team.title, value => { team.title = value; })));
    teams.append(select('Pessoas por página', String(draft.presentation?.peoplePerPage || 6), ['4', '5', '6'], value => { (draft.presentation ||= {}).peoplePerPage = Number(value); rebuildPeople(); render(); }));
    selectedPerson = Math.min(selectedPerson, draft.people.length - 1);
    const section = card('Integrantes · ' + draft.people.length);
    section.append(select('Escolha uma pessoa', String(selectedPerson), draft.people.map((person, index) => ({ value: String(index), label: String(index + 1).padStart(2, '0') + ' · ' + person.name + ' · ' + draft.teams.find(team => team.id === person.group)?.title })), value => { selectedPerson = Number(value); render(); }));
    const person = draft.people[selectedPerson];
    if (person) {
      grid(section, field('Nome', person.name, value => { person.name = value; }), select('Equipe', person.group, draft.teams.map(team => ({ value: team.id, label: team.title })), value => { person.group = value; rebuildPeople(); render(); }));
      section.append(field('Observação abaixo do nome', person.note || '', value => { person.note = value; }, { hint: 'Opcional. Vazio usa a identificação padrão da equipe.' }));
      mediaField(section, person, 'image', 'Retrato', 'image');
      const actions = el('div', 'pe-actions');
      actions.append(button('↑ Na ordem', () => { selectedPerson = move(draft.people, selectedPerson, -1); rebuildPeople(); render(); }), button('↓ Na ordem', () => { selectedPerson = move(draft.people, selectedPerson, 1); rebuildPeople(); render(); }), button('Remover do rascunho', () => { if (draft.people.length < 2) return; draft.people.splice(selectedPerson, 1); rebuildPeople(); changed(); render(); }, 'pe-danger'));
      section.append(actions); previewButton(section);
    }
    section.append(button('Adicionar pessoa', () => { draft.people.push({ id: uid('person'), name: 'Nome a preencher', group: draft.teams[0].id, image: null, slot: draft.people.length + 1 }); selectedPerson = draft.people.length - 1; rebuildPeople(); changed(); render(); }));
    const copy = card('Textos do ato'); copyFields(copy, ['starsKicker', 'starsTitle', 'starsQuote', 'starsFooter']);
  }
  function retimeCues() {
    let time = 0;
    draft.clip.cues.forEach(cue => { const duration = cue.end - cue.start; cue.start = time; cue.end = round(time + duration); time = cue.end; });
    draft.clip.cues.at(-1).end = draft.clip.duration;
  }
  function metricFields(parent, item, label) {
    const section = el('div', 'pe-stat-editor'); section.append(el('h4', '', label));
    grid(section,
      field('Valor numérico (opcional)', item.value, value => { item.value = value; }, { type: 'number' }),
      field('Número / texto exibido', item.display ?? item.value, value => { item.display = value; }, { hint: 'Preserve as casas e os separadores. Ex.: 51,40 ou 1.669.' }),
      field('Prefixo', item.prefix || '', value => { item.prefix = value; }, { hint: 'Ex.: + ou ≈' }),
      field('Sufixo / unidade', item.suffix || '', value => { item.suffix = value; }, { hint: 'Ex.: %, mil' }));
    section.append(field('Rótulo completo e escopo', item.label, value => { item.label = value; }), field('Rótulo curto no palco', item.shortLabel || '', value => { item.shortLabel = value; }, { hint: 'O rótulo completo fica preservado no projeto.' })); parent.append(section);
  }
  function cuePhotos(parent, cue) {
    const picked = cue.photoIds ||= [];
    parent.append(el('h4', '', 'Fotos deste quadro · ' + picked.length + ' / 6'));
    const chosen = el('div', 'pe-picked');
    picked.forEach((id, index) => {
      const photo = draft.clip.photos.find(item => item.id === id), row = el('div', 'pe-picked-row');
      row.append(el('span', '', photo?.caption || photo?.name || id), button('↑', () => { move(picked, index, -1); render(); }), button('↓', () => { move(picked, index, 1); render(); }), button('Retirar', () => { picked.splice(index, 1); changed(); render(); })); chosen.append(row);
    }); parent.append(chosen);
    const library = el('div', 'pe-photo-picker');
    draft.clip.photos.forEach(photo => {
      const label = el('label', 'pe-photo-choice'), input = el('input'); input.type = 'checkbox'; input.checked = picked.includes(photo.id);
      const source = imageURL(photo.image); if (source) { const image = el('img'); image.src = source; image.alt = ''; image.loading = 'lazy'; label.append(image); }
      label.append(input, el('span', '', photo.caption || photo.name || photo.id));
      input.addEventListener('change', () => { if (input.checked && picked.length >= 6) { input.checked = false; announce('Use até seis fotos por quadro; divida a cena para criar outro quadro.', true); return; } if (input.checked) picked.push(photo.id); else picked.splice(picked.indexOf(photo.id), 1); changed(); render(); }); library.append(label);
    }); parent.append(library);
  }
  function clip() {
    heading('03 · Cenas do clipe', 'Tudo segue o tempo da música. Alterar um limite ajusta a cena vizinha; salve para conferir o resultado no palco.');
    selectedCue = Math.min(selectedCue, draft.clip.cues.length - 1);
    const section = card('Escolha uma cena · ' + draft.clip.cues.length);
    const timestamp = value => Number.isFinite(value) ? value.toFixed(2) : '—';
    section.append(select('Cena do clipe', String(selectedCue), draft.clip.cues.map((cue, index) => ({ value: String(index), label: String(index + 1).padStart(2, '0') + ' · ' + timestamp(cue.start) + '–' + timestamp(cue.end) + 's · ' + (cue.kicker || cue.title || cue.id).replace(/\n/g, ' ') })), value => { selectedCue = Number(value); render(); }));
    const cue = draft.clip.cues[selectedCue];
    grid(section,
      field('Início em segundos', cue.start, value => { cue.start = value; if (selectedCue > 0) draft.clip.cues[selectedCue - 1].end = value; }, { type: 'number', disabled: selectedCue === 0 }),
      field('Fim em segundos', cue.end, value => { cue.end = value; if (selectedCue < draft.clip.cues.length - 1) draft.clip.cues[selectedCue + 1].start = value; else draft.clip.duration = value; }, { type: 'number' }));
    grid(section,
      field('Chamada', cue.kicker || '', value => { cue.kicker = value; }),
      field('Título (quebras de linha permitidas)', cue.title || '', value => { cue.title = value; }, { multiline: true }),
      field('Texto de apoio', cue.support || '', value => { cue.support = value; }, { multiline: true }),
      field('Nota / ressalva', cue.note || '', value => { cue.note = value; }, { multiline: true }));
    section.append(field('Seção / área no cabeçalho', cue.section || '', value => { cue.section = value; })); paletteSelect(section, cue.palette, value => { cue.palette = value; });
    const layouts = cue.kind === 'gallery' ? ['hero', 'duet', 'triptych', 'grid4', 'grid6'] : cue.kind === 'metric' ? ['total', 'structure', 'online', 'service', 'learning'] : [];
    if (layouts.length) section.append(select('Composição visual', cue.layout || layouts[0], layouts, value => { cue.layout = value; }));
    if (cue.hero) {
      metricFields(section, cue.hero, 'Destaque principal');
      (cue.secondary || []).forEach((item, index) => { metricFields(section, item, 'Apoio ' + (index + 1)); section.append(button('Remover apoio ' + (index + 1), () => { cue.secondary.splice(index, 1); changed(); render(); }, 'pe-danger')); });
      section.append(button('Adicionar indicador de apoio', () => { (cue.secondary ||= []).push({ value: null, display: '', label: 'Rótulo a preencher' }); changed(); render(); }));
    }
    if (cue.kind === 'gallery' || cue.photoIds) cuePhotos(section, cue);
    const actions = el('div', 'pe-actions');
    actions.append(button('↑ Mover cena', () => { selectedCue = move(draft.clip.cues, selectedCue, -1); retimeCues(); render(); }), button('↓ Mover cena', () => { selectedCue = move(draft.clip.cues, selectedCue, 1); retimeCues(); render(); }), button('Dividir cena em duas', () => {
      if (cue.end - cue.start < 0.2) { announce('A cena precisa ter pelo menos 0,2 segundo para ser dividida.', true); return; }
      const copy = clone(cue), middle = round((cue.start + cue.end) / 2); copy.id = uid('scene'); copy.start = middle; cue.end = middle; draft.clip.cues.splice(selectedCue + 1, 0, copy); selectedCue++; changed(); render();
    }), button('Remover cena e unir intervalo', () => {
      if (draft.clip.cues.length < 2) return;
      if (selectedCue > 0) draft.clip.cues[selectedCue - 1].end = cue.end; else draft.clip.cues[1].start = 0;
      draft.clip.cues.splice(selectedCue, 1); selectedCue = Math.max(0, selectedCue - 1); changed(); render();
    }, 'pe-danger')); section.append(actions); previewButton(section);
  }
  function photos() {
    heading('Biblioteca de fotos', 'Os arquivos originais continuam na pasta assets. Trocas e novas imagens importadas ficam guardadas localmente, sem envio para um servidor.');
    const section = card('Fotos disponíveis · ' + draft.clip.photos.length);
    selectedPhoto = Math.max(0, Math.min(selectedPhoto, draft.clip.photos.length - 1));
    if (draft.clip.photos.length) {
      section.append(select('Escolha uma foto', String(selectedPhoto), draft.clip.photos.map((photo, index) => ({ value: String(index), label: String(index + 1).padStart(3, '0') + ' · ' + (photo.category || 'Sem categoria') + ' · ' + (photo.caption || photo.name || photo.id) })), value => { selectedPhoto = Number(value); render(); }));
      const photo = draft.clip.photos[selectedPhoto];
      grid(section, field('Legenda', photo.caption || '', value => { photo.caption = value; }), field('Categoria', photo.category || '', value => { photo.category = value; }));
      mediaField(section, photo, 'image', 'Imagem', 'image');
      const used = draft.clip.cues.filter(cue => cue.photoIds?.includes(photo.id));
      section.append(el('p', 'pe-hint', used.length ? 'Usada em: ' + used.map(cue => cue.kicker || cue.title || cue.id).join(' · ') : 'Disponível para seleção nas cenas; ainda não vinculada a um quadro.'));
      const actions = el('div', 'pe-actions');
      actions.append(button('↑ Na biblioteca', () => { selectedPhoto = move(draft.clip.photos, selectedPhoto, -1); render(); }), button('↓ Na biblioteca', () => { selectedPhoto = move(draft.clip.photos, selectedPhoto, 1); render(); }), button('Remover da biblioteca e das cenas', () => {
        draft.clip.photos.splice(selectedPhoto, 1); draft.clip.cues.forEach(cue => { if (cue.photoIds) cue.photoIds = cue.photoIds.filter(id => id !== photo.id); }); changed(); render();
      }, 'pe-danger')); section.append(actions);
    }
    section.append(fileInput('Adicionar imagens à biblioteca', 'image/jpeg,image/png,image/webp,image/gif', async files => {
      let count = 0;
      for (const file of files) { const item = await ws().addMedia(file, { kind: 'image' }); draft.clip.photos.push({ id: uid('photo'), image: item.token, caption: '', name: file.name, category: 'Novas fotos', fit: 'cover', position: '50% 25%' }); count++; changed(); }
      selectedPhoto = Math.max(0, draft.clip.photos.length - 1); render(); announce(count + ' imagem(ns) no rascunho. Selecione-as nas cenas antes de salvar.');
    }, true));
  }
  function audio() {
    heading('Música e letra', 'Os tempos são em segundos do áudio. Mudanças de texto não criam marcações de palavras automaticamente.');
    const section = card('Faixa do terceiro ato');
    grid(section,
      field('Nome da música', draft.clip.songTitle || '', value => { draft.clip.songTitle = value; }),
      field('Duração do clipe em segundos', draft.clip.duration, value => { draft.clip.duration = value; draft.clip.cues.at(-1).end = value; }, { type: 'number', hint: 'Altera também o fim da última cena. Confira todas as legendas depois.' }),
      field('BPM da guia opcional', draft.clip.bpm, value => { draft.clip.bpm = value; }, { type: 'number', hint: 'Só é usado se o projeto não tiver arquivo de áudio.' }));
    mediaField(section, draft.clip, 'audioSrc', 'Áudio', 'audio');
    section.append(el('p', 'pe-hint', 'Trocar o áudio não remarca a letra: revise os tempos de cada linha e palavra. A duração precisa corresponder à gravação escolhida.'));
    const captions = card('Letra sincronizada · ' + draft.clip.lyrics.length + ' linhas');
    selectedLine = Math.max(0, Math.min(selectedLine, draft.clip.lyrics.length - 1));
    if (draft.clip.lyrics.length) {
      captions.append(select('Linha da letra', String(selectedLine), draft.clip.lyrics.map((line, index) => ({ value: String(index), label: String(index + 1).padStart(2, '0') + ' · ' + (line.start ?? '—') + 's · ' + line.text })), value => { selectedLine = Number(value); render(); }));
      const line = draft.clip.lyrics[selectedLine];
      grid(captions, field('Início da linha', line.start, value => { line.start = value; }, { type: 'number' }), field('Fim da linha', line.end, value => { line.end = value; }, { type: 'number' }));
      captions.append(field('Texto da linha', line.text, value => { line.text = value; }, { multiline: true, hint: 'Se as palavras abaixo não reconstruírem a frase, o projeto não poderá ser salvo até a correção.' }));
      const warning = el('p', 'pe-warning', 'Para retirar o destaque por palavra, use “Linha inteira”. Isso conserva o intervalo da linha e remove somente as marcações individuais.'); captions.append(warning);
      const actions = el('div', 'pe-actions');
      actions.append(button('Linha inteira (sem palavra a palavra)', async () => {
        if ((line.words || []).length && !await confirmAction('Remover as marcações por palavra desta linha? O texto e os tempos da linha serão mantidos.')) return;
        line.words = []; changed(); render();
      }), button('Recompor texto com as palavras', () => { if (!(line.words || []).length) return; line.text = line.words.map(word => word.text).join(' '); changed(); render(); })); captions.append(actions);
      (line.words || []).forEach((word, index) => {
        const row = el('div', 'pe-word-row'); row.append(field('Palavra ' + (index + 1), word.text, value => { word.text = value; }), field('Início', word.start, value => { word.start = value; }, { type: 'number' }), field('Fim', word.end, value => { word.end = value; }, { type: 'number' }), button('Retirar', () => { line.words.splice(index, 1); changed(); render(); }, 'pe-danger')); captions.append(row);
      });
      captions.append(button('Adicionar palavra com tempos a preencher', () => { (line.words ||= []).push({ text: '', start: null, end: null }); changed(); render(); }), button('Remover esta linha', () => { draft.clip.lyrics.splice(selectedLine, 1); changed(); render(); }, 'pe-danger'));
    }
    captions.append(button('Adicionar linha com tempos a preencher', () => { draft.clip.lyrics.push({ text: '', start: null, end: null, words: [] }); selectedLine = draft.clip.lyrics.length - 1; changed(); render(); }));
  }
  function finale() {
    heading('04 · Encerramento', 'Frases e títulos com avanço manual. As quebras de linha ficam preservadas.');
    selectedFinale = Math.min(selectedFinale, draft.finale.pages.length - 1);
    const section = card('Telas finais');
    section.append(select('Tela final', String(selectedFinale), draft.finale.pages.map((page, index) => ({ value: String(index), label: (index + 1) + ' · ' + page.title.replace(/\n/g, ' ') })), value => { selectedFinale = Number(value); render(); }));
    const page = draft.finale.pages[selectedFinale];
    section.append(field('Chamada', page.kicker || '', value => { page.kicker = value; }), field('Título', page.title, value => { page.title = value; }, { multiline: true, hint: selectedFinale === 0 ? 'Na primeira tela, a composição principal usa a frase abaixo. O título é a alternativa caso a frase esteja vazia.' : '' }), field('Frase', page.quote || '', value => { page.quote = value; }, { multiline: true }));
    const actions = el('div', 'pe-actions');
    actions.append(button('↑ Mover', () => { selectedFinale = move(draft.finale.pages, selectedFinale, -1); render(); }), button('↓ Mover', () => { selectedFinale = move(draft.finale.pages, selectedFinale, 1); render(); }), button('Adicionar tela final', () => { draft.finale.pages.push({ id: uid('finale'), title: 'Título a preencher', kicker: '', quote: '' }); selectedFinale = draft.finale.pages.length - 1; changed(); render(); }), button('Remover tela', () => { if (draft.finale.pages.length < 2) return; draft.finale.pages.splice(selectedFinale, 1); changed(); render(); }, 'pe-danger')); section.append(actions); copyFields(section, ['finaleCredit']); previewButton(section);
  }
  function colors() {
    heading('Paletas', 'As cores abaixo partem exatamente das paletas aprovadas. Salvar preserva as escolhas nas duas versões da proposta.');
    const palettes = { ...PALETTES, ...(draft.colors || {}) };
    Object.entries(palettes).forEach(([name, palette]) => {
      const section = card(name);
      grid(section, ...[['bg', 'Fundo'], ['accent', 'Destaque'], ['text', 'Texto']].map(([key, label]) => field(label, palette[key], value => {
        draft.colors ||= clone(PALETTES); draft.colors[name] ||= clone(palette); draft.colors[name][key] = value;
      }, { type: 'color' })));
    });
    const section = card('Paletas por ato');
    paletteSelect(section, draft.presentation?.introPalette || 'rose', value => { (draft.presentation ||= {}).introPalette = value; }, 'Tela inicial');
    paletteSelect(section, draft.presentation?.openingPalette || 'violet', value => { (draft.presentation ||= {}).openingPalette = value; }, 'Abertura');
    draft.manualPages.forEach((page, index) => paletteSelect(section, draft.presentation?.starsPalettes?.[index] || ['rose', 'violet', 'blue', 'petrol'][index % 4], value => {
      const presentation = draft.presentation ||= {}; presentation.starsPalettes ||= draft.manualPages.map((_, i) => ['rose', 'violet', 'blue', 'petrol'][i % 4]); presentation.starsPalettes[index] = value;
    }, 'Time · página ' + (index + 1)));
    draft.finale.pages.forEach((page, index) => paletteSelect(section, draft.presentation?.finalePalettes?.[index] || ['violet', 'rose'][index % 2], value => {
      const presentation = draft.presentation ||= {}; presentation.finalePalettes ||= draft.finale.pages.map((_, i) => ['violet', 'rose'][i % 2]); presentation.finalePalettes[index] = value;
    }, 'Encerramento · tela ' + (index + 1)));
    panel.append(el('p', 'pe-hint', 'A paleta de cada cena automática fica em “03 · Cenas do clipe”.'));
  }
  function commitAdvanced() {
    if (!advancedDirty) return true;
    try { draft = ws().validate(JSON.parse(advancedText)); advancedDirty = false; return true; }
    catch (error) { announce('JSON avançado: ' + error.message, true); return false; }
  }
  function advanced() {
    heading('JSON avançado', 'Opcional. Todos os controles principais estão nas outras abas. Alterações aqui também passam pela validação do projeto.');
    advancedText = JSON.stringify(draft, null, 2); advancedDirty = false;
    const section = card('Conteúdo completo');
    const jsonField = field('JSON do projeto', advancedText, value => { advancedText = value; advancedDirty = true; }, { multiline: true, rows: 24 });
    jsonField.querySelector('textarea').classList.add('pe-code'); section.append(jsonField);
    section.append(button('Validar e usar este JSON no rascunho', () => { if (commitAdvanced()) { changed(); announce('JSON válido no rascunho. Salve e aplique para usar no palco.'); } }));
  }
  function render() {
    panel.replaceChildren();
    navigation.querySelectorAll('button').forEach(button => { const chosen = button.dataset.tab === active; button.classList.toggle('is-current', chosen); button.setAttribute('aria-current', chosen ? 'page' : 'false'); });
    ({ general, opening, people, clip, photos, audio, finale, colors, advanced })[active](); update();
  }
  async function close(ask = true) {
    if (busy || confirmationResolve) return false;
    if (ask && dirty && !await confirmAction('Descartar o rascunho que ainda não foi salvo? A apresentação continuará com a última versão salva.')) return false;
    dialog.querySelectorAll('audio').forEach(audio => audio.pause());
    if (dialog.open && dialog.close) dialog.close(); else { dialog.hidden = true; dialog.removeAttribute('open'); }
    draft = null; advancedDirty = false; dirty = false; previouslyFocused?.focus(); return true;
  }
  async function open() {
    await ws().ready;
    if (dialog.open || draft) return;
    options.pause?.(); previouslyFocused = document.activeElement;
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (_) { /* dialog usa a camada superior do navegador. */ } }
    draft = clone(ws().getCurrent() || options.content); dirty = false; advancedDirty = false;
    const state = options.getState?.() || {}; selectedCue = Number.isInteger(state.cue) ? state.cue : 0; selectedFinale = state.act === 3 ? state.page || 0 : 0;
    active = ['opening', 'people', 'clip', 'finale'][state.act] || 'general';
    render(); dialog.hidden = false;
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    announce('Edição local. Nada muda no palco até Salvar e aplicar. ' + ws().getStorageInfo().message); navigation.querySelector('.is-current')?.focus();
  }
  async function applySaved(project, destination) {
    dirty = false;
    if (options.apply) await options.apply(project, { target: destination });
    else { try { window.sessionStorage.setItem('proposal-preview', JSON.stringify(destination)); } catch (_) { /* a cópia foi salva. */ } window.location.reload(); }
  }
  function init(settings) {
    if (options) return window.ProposalEditor;
    options = settings;
    const currentDisclaimer = document.querySelector('.p-intro-disclaimer span')?.textContent;
    if (currentDisclaimer) COPY.introDisclaimer[1] = currentDisclaimer;
    dialog = el('dialog', 'pe-dialog'); dialog.id = 'proposal-editor'; dialog.setAttribute('aria-label', 'Edição da apresentação');
    const header = el('header', 'pe-header'), title = el('div');
    title.append(el('p', 'pe-eyebrow', 'SEU SHOW. DO SEU JEITO.'), el('h1', '', 'Editar apresentação'));
    dirtyLabel = el('span', 'pe-version'); header.append(title, dirtyLabel, button('Fechar · Esc', () => close(), 'pe-close'));
    const body = el('div', 'pe-body'); navigation = el('nav', 'pe-nav'); navigation.setAttribute('aria-label', 'Seções de edição'); panel = el('main', 'pe-panel');
    TABS.forEach(([id, label]) => { const node = button(label, () => { if (!commitAdvanced()) return; dialog.querySelectorAll('audio').forEach(audio => audio.pause()); active = id; render(); panel.scrollTop = 0; }); node.dataset.tab = id; navigation.append(node); });
    body.append(navigation, panel);
    const footer = el('footer', 'pe-footer'), actions = el('div', 'pe-footer-actions'); status = el('p', 'pe-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const exportButton = button('Exportar projeto', () => operation(async () => { if (!commitAdvanced()) return; await ws().exportProject({ content: draft }); announce('Cópia JSON baixada, incluindo os uploads usados. Mantenha a pasta assets para os arquivos originais.'); })); exportButton.dataset.peOperation = 'true';
    const importButton = button('Importar e aplicar', () => importInput.click()); importButton.dataset.peOperation = 'true';
    const importInput = el('input'); importInput.type = 'file'; importInput.accept = '.json,application/json'; importInput.hidden = true;
    importInput.addEventListener('change', async () => { const file = importInput.files[0]; importInput.value = ''; if (!file || !await confirmAction('Aplicar este projeto importado? Ele substituirá a configuração salva neste navegador e descartará o rascunho atual.')) return; operation(async () => { const project = await ws().importProject(file); await applySaved(project, { act: 0, page: 0, time: 0 }); }); });
    const resetButton = button('Restaurar base original', async () => { if (!await confirmAction('Restaurar a base original desta pasta? Textos, números, fotos selecionadas, música e tempos salvos serão substituídos. Exporte antes se quiser preservar a versão atual.')) return; operation(async () => { const project = await ws().reset(); await applySaved(project, { act: 0, page: 0, time: 0 }); }); }, 'pe-danger'); resetButton.dataset.peOperation = 'true';
    saveButton = button('Salvar e aplicar', () => operation(async () => { if (!commitAdvanced()) return; const destination = target(); const project = await ws().save(draft); announce('Projeto salvo neste navegador. Aplicando à apresentação…'); await applySaved(project, destination); }), 'pe-primary'); saveButton.dataset.peOperation = 'true';
    actions.append(exportButton, importButton, resetButton, button('Cancelar', () => close()), saveButton, importInput); footer.append(status, actions); dialog.append(header, body, footer); document.body.append(dialog);
    dialog.addEventListener('cancel', event => { event.preventDefault(); if (confirmationResolve) finishConfirmation(false); else close(); });
    dialog.addEventListener('keydown', event => { event.stopPropagation(); });
    document.getElementById('p-edit')?.addEventListener('click', () => operationOpen());
    document.addEventListener('keydown', event => {
      if (event.key.toLowerCase() !== 'e' || event.ctrlKey || event.altKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable],dialog')) return;
      event.preventDefault(); operationOpen();
    });
    return window.ProposalEditor;
  }
  function operationOpen() { open().catch(error => { if (status) announce(error.message, true); console.warn('Editor da proposta:', error.message); }); }
  window.ProposalEditor = { init, open, close, isOpen: () => Boolean(draft) };
})();
