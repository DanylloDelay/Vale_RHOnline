/* Projeto local da proposta: configuração em JSON, uploads como Blobs no IndexedDB. */
(function (root) {
  'use strict';
  if (root.ProposalWorkspace) return;
  const FORMAT = 'rh-wrapped-proposal', VERSION = 1;
  const DATABASE = 'rh-wrapped-proposal-v1', LOCAL_KEY = DATABASE + ':current';
  const MAX_IMAGE = 25 * 1024 * 1024, MAX_AUDIO = 100 * 1024 * 1024, MAX_IMPORT = 350 * 1024 * 1024;
  const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
  const mimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/ogg', 'audio/webm', 'audio/flac', 'audio/aac']);
  const uploads = new Map(), urls = new Map();
  const clone = value => JSON.parse(JSON.stringify(value));
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const tokenPattern = /^upload:[a-z0-9-]{1,90}$/i;
  let defaults = null, current = null, database = null, operations = Promise.resolve();
  let storage = { persistent: false, mode: 'memory', message: 'Preparando o projeto local.' };
  function fail(message) { throw new Error(message); }
  function inspect(value, seen = new Set(), depth = 0) {
    if (depth > 35) fail('O projeto contém uma estrutura excessivamente profunda.');
    if (typeof value === 'number' && !Number.isFinite(value)) fail('O projeto contém um número inválido.');
    if (typeof value === 'string' && value.length > 2000000) fail('Um texto do projeto excedeu o limite.');
    if (!value || typeof value !== 'object') return;
    if (seen.has(value)) fail('O projeto contém uma referência circular.');
    seen.add(value);
    for (const key of Object.keys(value)) {
      if (forbidden.has(key)) fail('O projeto contém uma chave não permitida.');
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor.get || descriptor.set) fail('Propriedades calculadas não são permitidas no projeto.');
      inspect(value[key], seen, depth + 1);
    }
    seen.delete(value);
  }
  function text(value, label, empty = false, limit = 10000) {
    if (typeof value !== 'string' || value.length > limit || (!empty && !value.trim())) fail(label + ': preencha um texto válido.');
  }
  function array(value, label, min = 0, max = 5000) {
    if (!Array.isArray(value) || value.length < min || value.length > max) fail(label + ': quantidade de itens inválida.');
  }
  function unique(items, label) {
    const ids = new Set();
    for (const item of items) { text(item.id, label + ' — identificador', false, 100); if (ids.has(item.id)) fail(label + ': identificador repetido ' + item.id); ids.add(item.id); }
    return ids;
  }
  function assetPath(value) {
    return typeof value === 'string' && /^assets\/[a-z0-9_./ ()-]+$/i.test(value) && !value.includes('..') && !value.includes('//');
  }
  function media(value, label, allowMissing) {
    if (value == null || value === '') return;
    if (assetPath(value)) return;
    if (typeof value === 'string' && tokenPattern.test(value)) {
      if (!allowMissing && !uploads.has(value)) fail(label + ': o upload não está disponível. Importe novamente a mídia ou o projeto completo.');
      return;
    }
    fail(label + ': use um arquivo local da pasta assets ou importe uma mídia. URLs externas e data URLs não são aceitas.');
  }
  function references(value, result = new Set()) {
    if (typeof value === 'string' && tokenPattern.test(value)) result.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(item => references(item, result));
    return result;
  }
  function validate(input, options = {}) {
    inspect(input);
    const project = clone(input), missing = options.allowMissingMedia === true;
    text(project.title, 'Título', false, 200);
    if (!Number.isInteger(project.year) || project.year < 2000 || project.year > 2200) fail('Ano: use um inteiro entre 2000 e 2200.');
    array(project.areaWords, 'Nomes na abertura', 1, 20); project.areaWords.forEach(value => text(value, 'Nome na abertura'));
    array(project.areaCombined, 'Nomes reunidos', 1, 20); project.areaCombined.forEach(value => text(value, 'Nome reunido'));
    array(project.teams, 'Equipes', 1, 30); const teams = unique(project.teams, 'Equipe');
    project.teams.forEach(team => text(team.title, 'Nome da equipe'));
    array(project.people, 'Pessoas', 1, 500); const people = unique(project.people, 'Pessoa');
    project.people.forEach(person => {
      text(person.name, 'Nome da pessoa');
      if (!teams.has(person.group)) fail('Pessoa ' + person.name + ': equipe não encontrada.');
      media(person.image, 'Foto de ' + person.name, missing);
    });
    for (const team of project.teams) if (team.count !== project.people.filter(person => person.group === team.id).length) fail('A contagem da equipe ' + team.title + ' não corresponde às pessoas. Reorganize as páginas do time.');
    array(project.manualPages, 'Páginas do time', 1, 500); unique(project.manualPages, 'Página do time');
    const covered = new Set();
    for (const page of project.manualPages) {
      if (!teams.has(page.teamId)) fail('Página do time: equipe não encontrada.');
      array(page.peopleIds, 'Pessoas por página', 1, 6);
      for (const id of page.peopleIds) {
        if (!people.has(id) || covered.has(id)) fail('Cada pessoa precisa aparecer uma única vez nas páginas do time.');
        if (project.people.find(person => person.id === id).group !== page.teamId) fail('Uma pessoa está na página de outra equipe.');
        covered.add(id);
      }
    }
    if (covered.size !== people.size) fail('Há pessoas sem página na apresentação do time.');
    if (!project.clip || !Number.isFinite(project.clip.duration) || project.clip.duration <= 0 || project.clip.duration > 7200) fail('Duração do clipe: use segundos entre 0 e 7200.');
    if (!Number.isFinite(project.clip.bpm) || project.clip.bpm <= 0 || project.clip.bpm > 400) fail('BPM: use um valor maior que zero e até 400.');
    media(project.clip.audioSrc, 'Áudio do clipe', missing);
    array(project.clip.photos, 'Fotos', 0, 3000);
    const photos = unique(project.clip.photos, 'Foto');
    project.clip.photos.forEach(photo => { media(photo.image, 'Imagem ' + photo.id, missing); if (photo.caption != null) text(photo.caption, 'Legenda da foto', true); });
    array(project.clip.cues, 'Cenas do clipe', 1, 1000); unique(project.clip.cues, 'Cena');
    for (const cue of project.clip.cues) {
      if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end)) fail('Cena ' + cue.id + ': tempos inválidos.');
      text(cue.kind, 'Tipo da cena');
      if (cue.kind === 'metric' && (!cue.hero || typeof cue.hero !== 'object' || Array.isArray(cue.hero))) fail('Cena ' + cue.id + ': o destaque numérico principal é obrigatório.');
      for (const key of ['title', 'kicker', 'support', 'note']) if (cue[key] != null) text(cue[key], 'Cena ' + cue.id + ' — ' + key, true);
      if (cue.photoIds) { array(cue.photoIds, 'Fotos da cena', 0, 6); if (new Set(cue.photoIds).size !== cue.photoIds.length) fail('Uma foto está repetida na mesma cena.'); cue.photoIds.forEach(id => { if (!photos.has(id)) fail('Cena ' + cue.id + ': foto ' + id + ' não encontrada.'); }); }
      for (const item of [cue.hero, ...(cue.secondary || [])].filter(Boolean)) {
        if (item.value != null && !Number.isFinite(item.value)) fail('Cena ' + cue.id + ': valor numérico inválido.');
        text(item.label, 'Rótulo do indicador', false);
        if (item.display != null) text(item.display, 'Número exibido', false, 100);
        if (item.value == null && item.display == null) fail('Cena ' + cue.id + ': preencha um valor ou texto exibido para o indicador.');
      }
    }
    array(project.clip.lyrics, 'Linhas da letra', 0, 5000);
    for (const line of project.clip.lyrics) {
      if (line.end > project.clip.duration) fail('Uma linha da letra ultrapassa o final do clipe.');
      if (line.words?.length && line.words.map(word => word.text).join(' ') !== line.text) fail('As palavras sincronizadas precisam reconstruir o texto da linha. Edite as palavras ou use conscientemente o modo de linha inteira.');
    }
    array(project.finale?.pages, 'Frases finais', 1, 50);
    project.finale.pages.forEach(page => { text(page.title, 'Título do encerramento'); if (page.quote != null) text(page.quote, 'Frase do encerramento', true); });
    if (project.colors) for (const palette of Object.values(project.colors)) for (const value of Object.values(palette)) if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail('Paletas: use cores hexadecimais com seis dígitos.');
    if (!root.ProposalFlow || !root.ProposalLyrics) fail('O validador da apresentação ainda não carregou.');
    new root.ProposalFlow(project); new root.ProposalLyrics(project.clip.lyrics);
    for (const token of references(project)) if (!missing && !uploads.has(token)) fail('Mídia importada ausente: ' + token);
    return project;
  }
  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) { reject(new Error('IndexedDB indisponível.')); return; }
      const request = root.indexedDB.open(DATABASE, 1);
      const timeout = root.setTimeout(() => reject(new Error('O navegador demorou a liberar o armazenamento local.')), 8000);
      request.onupgradeneeded = () => { for (const name of ['projects', 'media']) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name); };
      request.onerror = () => { root.clearTimeout(timeout); reject(request.error); };
      request.onblocked = () => { root.clearTimeout(timeout); reject(new Error('Feche outras abas antigas da apresentação para liberar o armazenamento.')); };
      request.onsuccess = () => { root.clearTimeout(timeout); resolve(request.result); };
    });
  }
  function dbRead(store, key) {
    return new Promise((resolve, reject) => { const request = database.transaction(store, 'readonly').objectStore(store).get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  }
  function dbWrite(record, assets = []) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(assets.length ? ['projects', 'media'] : ['projects'], 'readwrite');
      transaction.objectStore('projects').put(record, 'current');
      assets.forEach(asset => transaction.objectStore('media').put(asset, asset.token));
      transaction.oncomplete = () => resolve(); transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('Não foi possível gravar o projeto.'));
    });
  }
  function register(asset) {
    const previous = urls.get(asset.token); if (previous) root.URL.revokeObjectURL(previous);
    uploads.set(asset.token, asset); urls.set(asset.token, root.URL.createObjectURL(asset.blob));
  }
  async function restoreUploads(project) {
    for (const token of references(project)) {
      if (!database) fail('O projeto salvo usa uploads que dependem do armazenamento local deste navegador.');
      const asset = await dbRead('media', token);
      if (!asset || !(asset.blob instanceof root.Blob)) fail('Um arquivo importado do projeto não está mais disponível: ' + token);
      register(asset);
    }
  }
  function record(content) { return { format: FORMAT, version: VERSION, content, savedAt: Date.now() }; }
  function unwrap(value) {
    if (value?.format !== FORMAT || value.version !== VERSION) fail('Selecione um projeto JSON exportado por este painel de edição.');
    inspect(value.content);
    return value.content;
  }
  function serialize(operation) {
    const next = operations.then(operation); operations = next.catch(() => {}); return next;
  }
  async function persist(project, assets = []) {
    const saved = record(project);
    if (database) {
      await dbWrite(saved, assets);
      try { root.localStorage.removeItem(LOCAL_KEY); } catch (_) { /* IndexedDB é a fonte principal. */ }
      storage = { persistent: true, mode: 'indexeddb', message: 'Salvo neste navegador. Exporte o projeto para ter uma cópia portátil.' };
    } else {
      if (assets.length || references(project).size) fail('Este navegador bloqueou o armazenamento de mídias. Habilite o IndexedDB antes de salvar uploads.');
      try { root.localStorage.setItem(LOCAL_KEY, JSON.stringify(saved)); }
      catch (_) { fail('O navegador não permitiu salvar. Exporte uma cópia do projeto e habilite o armazenamento local.'); }
      storage = { persistent: true, mode: 'localStorage', message: 'Configuração salva neste navegador. Uploads exigem IndexedDB.' };
    }
    assets.forEach(register); current = clone(project); root.PROPOSAL_CONTENT = clone(project); return clone(project);
  }
  async function initialize() {
    defaults = clone(root.PROPOSAL_CONTENT); current = clone(defaults);
    try { database = await openDatabase(); storage = { persistent: true, mode: 'indexeddb', message: 'Armazenamento local disponível.' }; }
    catch (error) { storage = { persistent: false, mode: 'memory', message: error.message + ' Sem uploads; configurações podem usar o armazenamento alternativo.' }; }
    let saved, fromDatabase, fromLocal;
    try { if (database) fromDatabase = await dbRead('projects', 'current'); }
    catch (error) { storage.message = 'Não foi possível ler a versão salva: ' + error.message; }
    try { fromLocal = JSON.parse(root.localStorage.getItem(LOCAL_KEY) || 'null'); }
    catch (_) { /* Um registro do IndexedDB ainda pode estar disponível. */ }
    saved = fromLocal && (!fromDatabase || (fromLocal.savedAt || 0) > (fromDatabase.savedAt || 0)) ? fromLocal : fromDatabase;
    if (saved) {
      try {
        const candidate = validate(unwrap(saved), { allowMissingMedia: true }); await restoreUploads(candidate); current = validate(candidate);
        if (saved === fromLocal) storage = { persistent: true, mode: 'localStorage', message: 'Configuração restaurada do armazenamento local. Exporte uma cópia portátil para guardar a versão.' };
      }
      catch (error) { storage.message = 'A versão salva não pôde ser aberta. A base original foi mantida. ' + error.message; }
    }
    root.PROPOSAL_CONTENT = clone(current); return root.PROPOSAL_CONTENT;
  }
  function normalizedType(file) {
    const aliases = { 'image/jpg': 'image/jpeg', 'audio/mp3': 'audio/mpeg', 'audio/x-m4a': 'audio/mp4', 'audio/x-flac': 'audio/flac' };
    let type = aliases[file.type] || file.type;
    if (!type) {
      const extension = String(file.name || '').split('.').pop().toLowerCase();
      type = ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', aac: 'audio/aac' })[extension];
    }
    if (!mimeTypes.has(type)) fail('Formato não aceito. Use JPEG, PNG, WebP, GIF ou um arquivo de áudio MP3, WAV, M4A, OGG, WebM, FLAC ou AAC.');
    return type;
  }
  async function checkedBlob(file, kind) {
    const type = normalizedType(file), image = type.startsWith('image/');
    if ((kind === 'image' && !image) || (kind === 'audio' && image)) fail('Escolha um arquivo do tipo solicitado.');
    if (!file.size || file.size > (image ? MAX_IMAGE : MAX_AUDIO)) fail(image ? 'A imagem precisa ter até 25 MB.' : 'O áudio precisa ter até 100 MB.');
    const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (image) {
      const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
      const valid = type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : type === 'image/png' ? [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)
        : type === 'image/webp' ? ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
        : /^GIF8[79]a$/.test(ascii(0, 6));
      if (!valid) fail('O arquivo não corresponde ao formato de imagem informado.');
    }
    return new root.Blob([file], { type });
  }
  async function addMedia(file, options = {}) {
    await api.ready;
    if (!database) fail('O navegador bloqueou o IndexedDB. Abra pelo endereço local em Chrome/Edge e habilite o armazenamento para importar mídias.');
    const blob = await checkedBlob(file, options.kind);
    const id = root.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const asset = { token: 'upload:' + id, name: String(file.name || 'mídia importada').slice(0, 200), type: blob.type, size: blob.size, blob };
    await new Promise((resolve, reject) => { const transaction = database.transaction('media', 'readwrite'); transaction.objectStore('media').put(asset, asset.token); transaction.oncomplete = resolve; transaction.onerror = transaction.onabort = () => reject(transaction.error); });
    register(asset); return { token: asset.token, url: urls.get(asset.token), name: asset.name, type: asset.type, size: asset.size };
  }
  async function removeMedia(token) {
    if (!uploads.has(token) || references(current).has(token)) return false;
    if (database) await new Promise((resolve, reject) => { const transaction = database.transaction('media', 'readwrite'); transaction.objectStore('media').delete(token); transaction.oncomplete = resolve; transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('A remoção da mídia foi interrompida.')); });
    if (urls.has(token)) root.URL.revokeObjectURL(urls.get(token)); urls.delete(token); uploads.delete(token); return true;
  }
  async function base64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return root.btoa(binary);
  }
  async function exportProject(options = {}) {
    await api.ready;
    const project = validate(options.content || current), assets = [];
    for (const token of references(project)) {
      const asset = uploads.get(token); if (!asset) fail('Mídia ausente no projeto: ' + token);
      assets.push({ token, name: asset.name, type: asset.type, size: asset.size, data: await base64(asset.blob) });
    }
    const output = { ...record(project), assets };
    if (options.download !== false) {
      const url = root.URL.createObjectURL(new root.Blob([JSON.stringify(output, null, 2)], { type: 'application/json' }));
      const anchor = root.document.createElement('a'); anchor.href = url; anchor.download = 'celebrar-quem-somos-projeto.json'; root.document.body.append(anchor); anchor.click(); anchor.remove(); root.setTimeout(() => root.URL.revokeObjectURL(url), 30000);
    }
    return output;
  }
  async function importProject(file) {
    await api.ready;
    if (!file || !file.size || file.size > MAX_IMPORT) fail('O arquivo de projeto está vazio ou excede 350 MB.');
    let envelope; try { envelope = JSON.parse(await file.text()); } catch (_) { fail('Não foi possível ler este JSON de projeto.'); }
    const project = validate(unwrap(envelope), { allowMissingMedia: true });
    array(envelope.assets || [], 'Mídias do projeto', 0, 3000);
    const assets = [], seen = new Set(), required = references(project);
    for (const item of envelope.assets || []) {
      if (!tokenPattern.test(item.token) || seen.has(item.token)) fail('O projeto contém um identificador de mídia inválido ou repetido.');
      seen.add(item.token);
      if (typeof item.data !== 'string' || item.data.length > Math.ceil(MAX_AUDIO / 3) * 4 + 4 || !/^[a-z0-9+/]+={0,2}$/i.test(item.data) || item.data.length % 4) fail('Uma mídia do projeto contém base64 inválido.');
      let binary; try { binary = root.atob(item.data); } catch (_) { fail('Não foi possível decodificar uma mídia.'); }
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      const input = new root.Blob([bytes], { type: item.type }); input.name = item.name;
      const blob = await checkedBlob(input);
      if (blob.size !== item.size) fail('O tamanho de uma mídia importada não corresponde ao manifesto.');
      assets.push({ token: item.token, name: String(item.name || 'mídia importada').slice(0, 200), type: blob.type, size: blob.size, blob });
    }
    for (const token of required) if (!seen.has(token)) fail('O arquivo não contém todas as mídias importadas necessárias.');
    return serialize(() => persist(project, assets));
  }
  const api = {
    ready: null, clone, validate, addMedia, removeMedia, exportProject, importProject,
    resolveMedia(value) { return assetPath(value) ? value : typeof value === 'string' && urls.has(value) ? urls.get(value) : ''; },
    save(project) { return serialize(async () => { await api.ready; return persist(validate(project)); }); },
    reset() { return serialize(async () => { await api.ready; return persist(validate(defaults)); }); },
    getCurrent() { return clone(current); }, getDefaults() { return clone(defaults); },
    getStorageInfo() { return { ...storage }; },
    getMediaInfo(token) { const item = uploads.get(token); return item ? { token, name: item.name, type: item.type, size: item.size } : null; }
  };
  root.ProposalWorkspace = api; api.ready = initialize();
})(window);
