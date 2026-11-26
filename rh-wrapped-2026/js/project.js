/* RH Wrapped 2026 — editable project, local persistence and portable exports. */
(function (global) {
  'use strict';

  const FORMAT = 'rh-wrapped-project';
  const VERSION = 1;
  const DATABASE = 'rh-wrapped-2026';
  const STORE = 'projects';
  const KEY = 'current';
  const LOCAL_KEY = DATABASE + ':' + KEY;
  const MAX_PROJECT_BYTES = 50 * 1024 * 1024;
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const TIMELINE = [
    ['opening', 0, 20], ['stars', 20, 35], ['hits', 55, 90],
    ['feats', 145, 45], ['memories', 190, 45], ['backstage', 235, 45], ['finale', 280, 20]
  ];
  const COPY_DEFAULTS = {
    openingKicker: 'O show vai começar', openingSubtitle: 'O nosso ano. No volume máximo.',
    starsKicker: 'As estrelas', starsTitle: 'O nosso\nline-up.',
    starsQuote: 'Todo grande espetáculo precisa de grandes artistas.',
    starsFooter: 'Cada talento, uma frequência. Juntos, o nosso som.',
    hitsKicker: 'No repeat', hitsTitle: 'Os nossos\ngrandes hits.',
    featsKicker: 'Os feats', featsTitle: 'O melhor acontece em parceria.',
    featsSubtitle: 'Quando a gente soma, o som vai além.',
    featsResult: 'Áreas e resultado conjunto a validar. Este é um exemplo de composição.',
    memoriesKicker: 'Entre uma batida e outra', memoriesTitle: 'O que a gente leva daqui.',
    memoriesSubtitle: 'Os encontros. As trocas. O que fica além dos números.',
    backstageKicker: 'Lado B / Bastidores', backstageTitle: 'Dá o rewind.',
    backstageQuote: 'Mas nem todo hit nasceu de primeira...',
    finaleKicker: 'Celebrar quem somos',
    closingQuote: 'Os números contam o que entregamos. As pessoas contam por que tudo isso foi possível.',
    closingTitle: 'Que venham os próximos hits.', closingCredit: 'Um álbum feito de gente.'
  };
  const COPY_KEYS = Object.keys(COPY_DEFAULTS);
  const ROOT_KEYS = ['title', 'year', 'subtitle', 'areaNames', 'demoMode', 'copy', 'duration', 'acts', 'people', 'hits', 'partners', 'memories', 'backstage'];
  const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const bytes = (text) => new global.Blob([text]).size;
  const errorText = (error) => String(error && error.message || error || 'Falha desconhecida');
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  let defaults = null;
  let current = null;
  let database = null;
  let readyPromise = null;
  let operations = Promise.resolve();
  let lastSavedAt = 0;
  let sourceRevision = null;
  let storage = { mode: 'memory', persistent: false, message: 'Carregando o projeto local.' };

  function fail(label, message) { throw new Error(label + ': ' + message); }

  function plain(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(label, 'deve ser um objeto.');
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) fail(label, 'formato de objeto não permitido.');
    if (Object.getOwnPropertySymbols(value).length) fail(label, 'chaves não permitidas.');
    return value;
  }

  function inspect(value, label = 'Projeto', seen = new Set(), depth = 0) {
    if (depth > 12) fail(label, 'estrutura excessivamente profunda.');
    if (!value || typeof value !== 'object') return;
    if (seen.has(value)) fail(label, 'referência circular não permitida.');
    seen.add(value);
    if (!Array.isArray(value)) plain(value, label);
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) fail(label, 'chave não permitida: ' + key + '.');
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || descriptor.get || descriptor.set) fail(label, 'propriedades calculadas não são permitidas.');
      inspect(value[key], label + '.' + key, seen, depth + 1);
    }
    seen.delete(value);
  }

  function keys(value, allowed, required, label) {
    plain(value, label);
    for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(label, 'campo desconhecido: ' + key + '.');
    for (const key of required) if (!own(value, key)) fail(label, 'campo obrigatório ausente: ' + key + '.');
  }

  function text(value, limit, label, allowEmpty = false) {
    if (typeof value !== 'string') fail(label, 'deve conter texto.');
    const result = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (!allowEmpty && !result) fail(label, 'preencha este campo.');
    if (result.length > limit) fail(label, 'limite de ' + limit + ' caracteres.');
    return result;
  }

  function list(value, min, max, label, item) {
    if (!Array.isArray(value) || value.length < min || value.length > max) fail(label, 'use de ' + min + ' a ' + max + ' itens.');
    // Sparse arrays are not valid editor content, even if their length is correct.
    for (let index = 0; index < value.length; index++) if (!own(value, index)) fail(label, 'há um item ausente.');
    return value.map((entry, index) => item(entry, label + '[' + (index + 1) + ']'));
  }

  function image(value, label) {
    if (typeof value !== 'string') fail(label, 'a imagem deve ser um caminho local ou imagem incorporada.');
    if (/^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:svg|png|jpe?g|webp)$/i.test(value) && !value.includes('..')) return value;
    if (value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 40) fail(label, 'a imagem excede 5 MB.');
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]*={0,2})$/.exec(value);
    if (!match || !match[2] || match[2].length % 4 !== 0) fail(label, 'use JPEG, PNG ou WebP; URLs externas e SVG incorporado não são permitidos.');
    const payload = match[2];
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    const decodedBytes = payload.length / 4 * 3 - padding;
    if (decodedBytes > MAX_IMAGE_BYTES) fail(label, 'a imagem excede 5 MB.');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    if (padding === 2 && (alphabet.indexOf(payload[payload.length - 3]) & 15) !== 0 || padding === 1 && (alphabet.indexOf(payload[payload.length - 2]) & 3) !== 0) fail(label, 'base64 inválido.');
    let decoded;
    try { decoded = global.atob(payload); } catch (_) { fail(label, 'base64 inválido.'); }
    const png = decoded.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => decoded.charCodeAt(index) === byte);
    const jpeg = decoded.length >= 3 && decoded.charCodeAt(0) === 255 && decoded.charCodeAt(1) === 216 && decoded.charCodeAt(2) === 255;
    const webp = decoded.length >= 12 && decoded.slice(0, 4) === 'RIFF' && decoded.slice(8, 12) === 'WEBP';
    if (match[1] === 'png' && !png || match[1] === 'jpeg' && !jpeg || match[1] === 'webp' && !webp) fail(label, 'o conteúdo não corresponde ao formato da imagem.');
    return value;
  }

  function validate(input, seed = false) {
    inspect(input);
    keys(input, ROOT_KEYS, ['title', 'year', 'duration', 'acts', 'people', 'hits', 'partners', 'memories', 'backstage'], 'Projeto');
    if (input.duration !== 300) fail('Duração', 'o storyboard aprovado tem exatamente 300 segundos.');
    if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2100) fail('Ano', 'use um número inteiro entre 2000 e 2100.');
    const fallback = seed ? null : defaults;
    const result = {
      title: text(input.title, 70, 'Título'),
      year: input.year,
      subtitle: text(own(input, 'subtitle') ? input.subtitle : fallback ? fallback.subtitle : 'RH Matricial · Projetos · RH Online', 120, 'Subtítulo', true),
      areaNames: list(own(input, 'areaNames') ? input.areaNames : fallback ? fallback.areaNames : ['RH MATRICIAL', 'PROJETOS', 'RH ONLINE'], 3, 3, 'Áreas', (value, label) => text(value, 60, label)),
      demoMode: own(input, 'demoMode') ? input.demoMode : fallback ? fallback.demoMode : true,
      copy: {}, duration: 300,
      acts: list(input.acts, 7, 7, 'Atos', (act, label) => {
        keys(act, ['id', 'title', 'start', 'duration', 'kicker'], ['id', 'title', 'start', 'duration', 'kicker'], label);
        return { id: act.id, title: text(act.title, 60, label + '.title'), start: act.start, duration: act.duration, kicker: text(act.kicker, 350, label + '.kicker', true) };
      }),
      people: list(input.people, 1, 24, 'Integrantes', (person, label) => {
        keys(person, ['name', 'role', 'image'], ['name', 'role', 'image'], label);
        return { name: text(person.name, 80, label + '.name'), role: text(person.role, 120, label + '.role', true), image: image(person.image, label + '.image') };
      }),
      hits: list(input.hits, 1, 8, 'Hits', (hit, label) => {
        keys(hit, ['title', 'subtitle', 'value', 'unit', 'impact', 'color', 'image'], ['title', 'subtitle', 'value', 'unit', 'impact', 'color', 'image'], label);
        if (typeof hit.value !== 'number' || !Number.isFinite(hit.value) || hit.value < 0 || hit.value > 1e9) fail(label + '.value', 'use um número de 0 a 1.000.000.000.');
        if (typeof hit.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(hit.color)) fail(label + '.color', 'use uma cor hexadecimal com seis dígitos.');
        return { title: text(hit.title, 90, label + '.title'), subtitle: text(hit.subtitle, 350, label + '.subtitle', true), value: hit.value, unit: text(hit.unit, 80, label + '.unit', true), impact: text(hit.impact, 60, label + '.impact', true), color: hit.color.toLowerCase(), image: image(hit.image, label + '.image') };
      }),
      partners: list(input.partners, 2, 2, 'Parcerias', (partner, label) => {
        keys(partner, ['name', 'description'], ['name', 'description'], label);
        return { name: text(partner.name, 90, label + '.name'), description: text(partner.description, 350, label + '.description', true) };
      }),
      memories: list(input.memories, 1, 24, 'Registros', (memory, label) => {
        keys(memory, ['image', 'caption'], ['image', 'caption'], label);
        return { image: image(memory.image, label + '.image'), caption: text(memory.caption, 160, label + '.caption', true) };
      }),
      backstage: list(input.backstage, 1, 6, 'Bastidores', (entry, label) => {
        keys(entry, ['title', 'text'], ['title', 'text'], label);
        return { title: text(entry.title, 90, label + '.title'), text: text(entry.text, 350, label + '.text', true) };
      })
    };
    if (typeof result.demoMode !== 'boolean') fail('Demonstração', 'use verdadeiro ou falso.');
    result.acts.forEach((act, index) => {
      const expected = TIMELINE[index];
      if (act.id !== expected[0] || act.start !== expected[1] || act.duration !== expected[2]) fail('Ato ' + (index + 1), 'a sequência e os tempos do storyboard aprovado não podem ser alterados.');
    });
    const copy = own(input, 'copy') ? input.copy : fallback ? fallback.copy : COPY_DEFAULTS;
    keys(copy, COPY_KEYS, COPY_KEYS, 'Textos da apresentação');
    for (const key of COPY_KEYS) result.copy[key] = text(copy[key], 350, 'Textos.' + key, true);
    return result;
  }

  function captureDefaults() {
    if (defaults) return;
    defaults = validate(global.SHOW_DEFAULTS || global.SHOW_CONTENT, true);
    global.SHOW_DEFAULTS = clone(defaults);
    current = clone(defaults);
  }

  function envelope(content) { return { format: FORMAT, version: VERSION, content }; }

  function unwrap(value) {
    inspect(value);
    keys(value, ['format', 'version', 'content'], ['format', 'version', 'content'], 'Arquivo de projeto');
    if (value.format !== FORMAT || value.version !== VERSION) fail('Arquivo de projeto', 'formato ou versão não compatível. Use um JSON exportado por esta apresentação.');
    return validate(value.content);
  }

  function storedRecord(value) {
    inspect(value);
    keys(value, ['format', 'version', 'content', 'savedAt', 'sourceRevision'], ['format', 'version', 'content'], 'Projeto salvo');
    if (own(value, 'savedAt') && (!Number.isSafeInteger(value.savedAt) || value.savedAt < 0)) fail('Projeto salvo', 'data de gravação inválida.');
    if (own(value, 'sourceRevision') && (typeof value.sourceRevision !== 'string' || !/^v1-[0-9a-f]{8}-[0-9]+$/.test(value.sourceRevision))) fail('Projeto salvo', 'revisão de origem inválida.');
    return { content: unwrap({ format: value.format, version: value.version, content: value.content }), savedAt: value.savedAt || 0, sourceRevision: value.sourceRevision || null };
  }

  function revision(content) {
    const serialized = JSON.stringify(content);
    let hash = 2166136261;
    for (let index = 0; index < serialized.length; index++) hash = Math.imul(hash ^ serialized.charCodeAt(index), 16777619) >>> 0;
    return 'v1-' + hash.toString(16).padStart(8, '0') + '-' + serialized.length;
  }

  function status(mode, message) { storage = { mode, persistent: mode !== 'memory', message }; }

  function changed() {
    global.SHOW_CONTENT = clone(current);
    global.document.dispatchEvent(new global.CustomEvent('wrapped:content-changed', { detail: { content: clone(current), storage: { ...storage } } }));
  }

  function localStore() {
    const local = global.localStorage;
    if (!local || typeof local.getItem !== 'function' || typeof local.setItem !== 'function') throw new Error('Armazenamento alternativo indisponível.');
    return local;
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) { reject(new Error('IndexedDB indisponível.')); return; }
      let finished = false;
      let request;
      const finish = (error, value) => {
        if (finished) { if (value) value.close(); return; }
        finished = true;
        global.clearTimeout(timer);
        error ? reject(error) : resolve(value);
      };
      const timer = global.setTimeout(() => finish(new Error('O armazenamento local demorou a responder.')), 2500);
      try { request = global.indexedDB.open(DATABASE, 1); } catch (error) { finish(error); return; }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => finish(null, request.result);
      request.onerror = () => finish(request.error || new Error('Não foi possível abrir o armazenamento local.'));
      request.onblocked = () => finish(new Error('O armazenamento local está ocupado em outra aba.'));
    });
  }

  function databaseRead() {
    return new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = database.transaction(STORE, 'readonly');
        const request = transaction.objectStore(STORE).get(KEY);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Não foi possível ler o projeto salvo.'));
        transaction.onerror = () => reject(transaction.error || new Error('Não foi possível ler o projeto salvo.'));
        transaction.onabort = transaction.onerror;
      } catch (error) { reject(error); }
    });
  }

  function databaseWrite(record) {
    return new Promise((resolve, reject) => {
      try {
        const transaction = database.transaction(STORE, 'readwrite');
        transaction.objectStore(STORE).put(record, KEY);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('Não foi possível salvar o projeto.'));
        transaction.onabort = transaction.onerror;
      } catch (error) { reject(error); }
    });
  }

  async function initialize() {
    captureDefaults();
    const candidates = [];
    const recoveryErrors = [];
    let localAvailable = false;
    const embedded = own(global, 'WRAPPED_EMBEDDED_PROJECT');
    let source = defaults;
    if (embedded) {
      try { source = validate(global.WRAPPED_EMBEDDED_PROJECT); }
      catch (error) { recoveryErrors.push('O projeto incorporado ao HTML é inválido: ' + errorText(error)); }
    }
    sourceRevision = revision(source);
    current = clone(source);
    try {
      database = await openDatabase();
      const opened = database;
      database.onversionchange = () => { opened.close(); if (database === opened) { database = null; status('memory', 'Armazenamento atualizado em outra aba. Exporte o projeto para preservar suas alterações.'); } };
      const saved = await databaseRead();
      if (saved !== null && saved !== undefined) {
        try { candidates.push({ ...storedRecord(saved), mode: 'indexeddb' }); }
        catch (error) { recoveryErrors.push(errorText(error)); }
      }
      status('indexeddb', 'Projeto salvo neste navegador. Exporte um JSON para fazer uma cópia.');
    } catch (_) {
      if (database) { try { database.close(); } catch (_) { /* already closed */ } database = null; }
    }
    // A fallback copy can be newer than a readable but full IndexedDB database.
    // Read both stores and compare internal timestamps so reload never restores a stale copy.
    try {
      const raw = localStore().getItem(LOCAL_KEY);
      localAvailable = true;
      if (raw) {
        try { candidates.push({ ...storedRecord(JSON.parse(raw)), mode: 'localStorage' }); }
        catch (error) { recoveryErrors.push(errorText(error)); }
      }
    } catch (_) { /* IndexedDB may still be available. */ }
    if (!database) status(localAvailable ? 'localStorage' : 'memory', localAvailable
      ? 'Projeto salvo neste navegador com armazenamento alternativo. Exporte um JSON para fazer uma cópia.'
      : 'As alterações ficarão apenas nesta aba. O navegador bloqueou o armazenamento local; exporte um JSON antes de fechar.');
    const matching = candidates.filter((entry) => entry.sourceRevision === sourceRevision || !entry.sourceRevision && !embedded);
    matching.sort((a, b) => b.savedAt - a.savedAt);
    const selected = matching[0];
    if (selected) {
      current = selected.content;
      lastSavedAt = selected.savedAt;
      if (selected.mode === 'localStorage') status('localStorage', 'Projeto recuperado do armazenamento alternativo mais recente. Exporte um JSON para fazer uma cópia.');
    }
    if (recoveryErrors.length) storage.message = selected
      ? 'Uma cópia local estava inválida. A última versão válida foi recuperada; exporte um JSON para preservar o projeto.'
      : 'O projeto salvo não pôde ser recuperado: ' + recoveryErrors[0] + ' A versão de origem foi carregada; importe uma cópia JSON válida.';
    changed();
    return clone(current);
  }

  function ready() {
    if (!readyPromise) readyPromise = initialize();
    return readyPromise.then(() => clone(current));
  }

  function enqueue(operation) {
    const pending = operations.then(operation);
    operations = pending.catch(() => {});
    return pending;
  }

  async function commit(content) {
    const savedAt = Math.max(Date.now(), lastSavedAt + 1);
    const record = { ...envelope(content), savedAt, sourceRevision };
    const encoded = JSON.stringify(record);
    if (bytes(encoded) > MAX_PROJECT_BYTES) fail('Projeto', 'o conjunto de textos e imagens excede 50 MB. Reduza as imagens antes de salvar.');
    let saved = false;
    if (database) {
      try {
        await databaseWrite(record);
        status('indexeddb', 'Projeto salvo neste navegador. Exporte um JSON para fazer uma cópia.');
        saved = true;
      } catch (_) {
        try { database.close(); } catch (_) { /* already closed */ }
        database = null;
      }
    }
    if (!saved) {
      try {
        localStore().setItem(LOCAL_KEY, encoded);
        status('localStorage', 'Projeto salvo neste navegador com armazenamento alternativo. Exporte um JSON para fazer uma cópia.');
      } catch (_) {
        status('memory', 'O espaço local está cheio ou indisponível. As alterações estão apenas nesta aba; exporte um JSON antes de fechar para não perdê-las.');
      }
    }
    current = clone(content);
    lastSavedAt = savedAt;
    changed();
    return clone(current);
  }

  function save(content) {
    let snapshot;
    try { inspect(content); snapshot = clone(content); } catch (error) { return Promise.reject(error); }
    return enqueue(async () => { await ready(); return commit(validate(snapshot)); });
  }

  function reset() { return enqueue(async () => { await ready(); return commit(clone(defaults)); }); }

  function importProject(file) {
    if (!file || typeof file.text !== 'function' || typeof file.size !== 'number' || file.size <= 0 || file.size > MAX_PROJECT_BYTES) return Promise.reject(new Error('Escolha um arquivo JSON de projeto com até 50 MB.'));
    return enqueue(async () => {
      await ready();
      const raw = await file.text();
      if (typeof raw !== 'string' || raw.length > MAX_PROJECT_BYTES || bytes(raw) > MAX_PROJECT_BYTES) throw new Error('O arquivo de projeto excede 50 MB.');
      let parsed;
      try { parsed = JSON.parse(raw); } catch (_) { throw new Error('Não foi possível ler o JSON. Escolha um arquivo de projeto exportado por esta apresentação.'); }
      return commit(unwrap(parsed));
    });
  }

  function download(blob, filename) {
    if (!global.URL || typeof global.URL.createObjectURL !== 'function') throw new Error('Este navegador não permite exportar arquivos. Use um navegador desktop atualizado.');
    const url = global.URL.createObjectURL(blob);
    const link = global.document.createElement('a');
    link.href = url;
    link.download = filename;
    link.hidden = true;
    global.document.body.appendChild(link);
    try { link.click(); } finally { link.remove(); global.setTimeout(() => global.URL.revokeObjectURL(url), 1500); }
    return blob;
  }

  async function exportProject() {
    await ready();
    await operations;
    const record = envelope(clone(current));
    let encoded = JSON.stringify(record, null, 2);
    if (bytes(encoded) > MAX_PROJECT_BYTES) encoded = JSON.stringify(record);
    return download(new global.Blob([encoded], { type: 'application/json;charset=utf-8' }), 'rh-wrapped-2026-projeto.json');
  }

  async function exportPresentation() {
    await ready();
    await operations;
    if (!global.WrappedExportBundle || typeof global.WrappedExportBundle.build !== 'function') throw new Error('O pacote de exportação HTML não foi carregado. Abra a versão completa do projeto e tente novamente.');
    const blob = await global.WrappedExportBundle.build(clone(current));
    if (!(blob instanceof global.Blob) || !/^text\/html(?:;|$)/i.test(blob.type) || blob.size === 0) throw new Error('Não foi possível preparar o HTML portátil. O projeto permanece salvo; tente exportar novamente.');
    return download(blob, 'rh-wrapped-2026.html');
  }

  global.WrappedProject = {
    ready,
    get() { captureDefaults(); return clone(current); },
    save,
    reset,
    importProject,
    exportProject,
    exportPresentation,
    getStorageInfo() { return { ...storage }; }
  };
})(window);
