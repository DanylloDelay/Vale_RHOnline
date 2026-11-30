/* Estado compartilhado do RH Wrapped. Somente a cópia do GitHub carrega este adaptador. */
(function (root) {
  'use strict';
  const local = root.ProposalWorkspace;
  if (!local || local.firebase) return;
  const CONFIG = root.PROPOSAL_FIREBASE_CONFIG || {};
  const SDK = root.ProposalFirebaseSDK;
  const ownerEmail = String(CONFIG.authorizedEditorEmail || '').trim().toLowerCase();
  const adminLogin = {
    username: String(CONFIG.adminLogin?.username || '').trim().toLowerCase(),
    email: String(CONFIG.adminLogin?.email || '').trim().toLowerCase(),
    uid: String(CONFIG.adminLogin?.uid || '').trim(),
    claim: String(CONFIG.adminLogin?.claim || '').trim()
  };
  const adminMode = Object.values(adminLogin).every(Boolean);
  const namespace = String(CONFIG.databasePath || 'rhWrapped2026');
  const FILE = /^assets\/firebase\/(m\d{3}|a[01])\.(webp|jpg|png|gif|mp3|wav|m4a|ogg|webm|flac|aac)$/i;
  // Somente arquivos imutáveis conferidos e espelhados pelo publicador podem usar o caminho estático.
  const publishedAssets = new Set(Array.isArray(root.PROPOSAL_PUBLISHED?.firebaseAssets)
    ? root.PROPOSAL_PUBLISHED.firebaseAssets.filter(value => typeof value === 'string' && FILE.test(value)) : []);
  const UPLOAD = /^upload:[a-z0-9-]{1,90}$/i;
  const MAX_IMAGE = 300 * 1024, MAX_AUDIO = 5 * 1024 * 1024, MAX_JSON = 2 * 1024 * 1024;
  const TYPES = new Set(['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/ogg', 'audio/webm', 'audio/flac', 'audio/aac']);
  const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'audio/flac': 'flac', 'audio/aac': 'aac' };
  const doc = root.document, clone = local.clone;
  const assets = new Map(), urls = new Map(), mediaRequests = new Map();
  let content = null, revision = null, updatedAt = null;
  let app, auth, db, user = null, cacheDB = null, mediaIndex = null;
  let authMemory = false, authUsable = true;
  let identityAuthorized = false, identityGeneration = 0;
  let connected = false, transportConnected = false, initialized = false, permissionRejected = false;
  let busy = false, refreshing = false, pending = null, warning = '', operations = Promise.resolve();
  let bar, statusLabel, refreshButton, accountButton, login, loginMessage, emailInput, passwordInput, authBusy = false;
  let loginPreviouslyFocused = null, loginActions = [];
  const fail = message => { throw new Error(message); };
  const normalizedEmail = value => String(value || '').trim().toLowerCase();
  const canEdit = () => Boolean(authUsable && user && identityAuthorized && !permissionRejected);
  const readRef = suffix => SDK.ref(db, namespace + (suffix ? '/' + suffix : ''));
  const snapshotValue = snapshot => snapshot && typeof snapshot.val === 'function' ? snapshot.val() : null;
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  function walk(value, predicate, found = new Set()) {
    if (typeof value === 'string' && predicate(value)) found.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(item => walk(item, predicate, found));
    return found;
  }
  function replace(value, map) {
    if (typeof value === 'string') return map.get(value) || value;
    if (Array.isArray(value)) return value.map(item => replace(item, map));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item, map)]));
    return value;
  }
  function serial(operation) { const result = operations.then(operation); operations = result.catch(() => {}); return result; }
  function deadline(promise, ms = 20000) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => { timer = root.setTimeout(() => reject(new Error('O Firebase demorou a responder. Confira a conexão e tente atualizar.')), ms); })]).finally(() => root.clearTimeout(timer));
  }
  function errorMessage(error) {
    const code = String(error?.code || '').toLowerCase();
    if (/invalid-credential|wrong-password|user-not-found/.test(code)) return adminMode ? 'Usuário ou senha incorretos.' : 'E-mail ou senha incorretos.';
    if (/email-already-in-use/.test(code)) return 'Este e-mail já tem acesso cadastrado. Use Entrar ou Redefinir senha.';
    if (/weak-password/.test(code)) return 'Use uma senha com pelo menos seis caracteres.';
    if (/invalid-email/.test(code)) return 'Preencha um e-mail válido.';
    if (/too-many-requests/.test(code)) return 'Muitas tentativas. Aguarde um pouco antes de tentar novamente.';
    if (/operation-not-allowed/.test(code)) return 'O acesso por e-mail e senha precisa estar habilitado no Firebase.';
    if (/permission[_-]denied|unauthorized/.test(code)) return adminMode ? 'O Firebase não autorizou esta alteração. Entre novamente com o usuário autorizado.' : 'O Firebase não autorizou esta alteração. Confirme o e-mail da conta autorizada e entre novamente.';
    if (/network-request-failed|unavailable|disconnected/.test(code)) return 'Não foi possível conectar ao Firebase. O rascunho foi preservado.';
    return error?.message || String(error);
  }
  function counts() {
    const keys = Object.keys(mediaIndex || {}).filter(key => mediaIndex[key] === true);
    return { images: keys.filter(key => /^m\d{3}$/.test(key)).length, audio: keys.filter(key => /^a[01]$/.test(key)).length };
  }
  function storageMessage() {
    if (!connected || !transportConnected) return 'OFFLINE — usando a última configuração deste navegador. Arquivos já guardados podem ser exibidos. Reconecte antes de salvar a versão compartilhada.';
    if (!canEdit()) return adminMode ? 'Online · somente leitura. Entre com o usuário autorizado para editar a versão compartilhada.' : user && !user.emailVerified ? 'Confirme o e-mail da conta autorizada para editar. A visualização continua pública.' : 'Online · somente leitura. Entre com a conta autorizada e confirme o e-mail para editar.';
    if (pending != null) return 'Outra versão foi salva. Exporte seu rascunho e atualize antes de aplicar alterações.';
    const quota = counts();
    return 'Online · versão ' + revision + '. Salvar e aplicar altera a apresentação compartilhada. Plano gratuito: até 100 novas imagens (' + quota.images + ' usadas) e 2 novos áudios (' + quota.audio + ' usados). Imagens: até 300 KB após otimização; áudio: até 5 MiB. ' + (authMemory ? 'Sessão temporária: entre novamente ao reabrir a página. ' : '') + warning;
  }
  function paint() {
    const online = connected && transportConnected;
    if (doc?.body) {
      doc.body.dataset.proposalFirebase = online ? pending != null ? 'pending' : 'online' : 'offline';
      doc.body.dataset.proposalFirebaseEditable = String(canEdit());
      const edit = doc.getElementById('p-edit'); if (edit) edit.hidden = !canEdit();
    }
    if (bar) {
      statusLabel.textContent = busy && !transportConnected ? 'Salvamento aguardando conexão' : online ? pending != null ? 'Nova versão disponível' : 'Online · versão ' + revision + (canEdit() ? '' : ' · leitura') : 'OFFLINE · cópia deste navegador';
      bar.dataset.state = online ? pending != null ? 'pending' : 'online' : 'offline'; bar.title = storageMessage();
      refreshButton.hidden = online && pending == null; refreshButton.disabled = refreshing || busy;
      refreshButton.textContent = refreshing ? 'Atualizando…' : pending != null ? 'Atualizar versão' : 'Reconectar';
      accountButton.textContent = user ? adminMode || user.emailVerified ? 'Minha conta' : 'Confirmar e-mail' : 'Entrar para editar';
    }
    if (login) {
      const displayName = adminMode && normalizedEmail(user?.email) === adminLogin.email ? adminLogin.username : user?.email || 'Conta conectada';
      login.querySelector('[data-pf-account]').textContent = (adminMode ? user ? displayName + (canEdit() ? ' · acesso autorizado' : ' · somente leitura') : 'Entre com o usuário e a senha do projeto ou com o e-mail corporativo autorizado. Nenhuma senha é gravada neste projeto.' : user ? displayName + (user.emailVerified ? ' · e-mail confirmado' : ' · e-mail ainda não confirmado') : 'A edição usa e-mail e senha do Firebase. Nenhuma senha é gravada neste projeto.') + (authMemory ? ' Sessão temporária: o acesso será solicitado ao reabrir.' : '');
      login.querySelectorAll('[data-pf-verified-action]').forEach(node => { node.hidden = !user || user.emailVerified; });
      login.querySelector('[data-pf-signout]').hidden = !user;
      loginActions.forEach(node => { node.disabled = authBusy; });
    }
  }
  function savePreview() {
    const state = root.RHProposal?.getState?.(); if (!state) return;
    try { root.sessionStorage.setItem('proposal-preview', JSON.stringify({ act: state.act, page: state.page, time: state.time })); } catch (_) { /* Sem restauração da posição. */ }
  }
  const editorOpen = () => root.ProposalEditor?.isOpen?.() === true;
  const clipPlaying = () => { const state = root.RHProposal?.getState?.(); return state?.act === 2 && state.playing === true; };
  function openCache() {
    return new Promise(resolve => {
      if (!root.indexedDB) { resolve(null); return; }
      const request = root.indexedDB.open('rh-wrapped-firebase-media-v1', 1);
      const timer = root.setTimeout(() => resolve(null), 6000);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('media')) request.result.createObjectStore('media'); };
      request.onerror = request.onblocked = () => { root.clearTimeout(timer); resolve(null); };
      request.onsuccess = () => { root.clearTimeout(timer); resolve(request.result); };
    });
  }
  const cacheKey = value => String(CONFIG.firebaseConfig?.projectId || '') + ':' + namespace + ':' + value;
  async function cachedMedia(value) {
    if (!cacheDB) return null;
    try { return await new Promise((resolve, reject) => { const request = cacheDB.transaction('media', 'readonly').objectStore('media').get(cacheKey(value)); request.onsuccess = () => resolve(request.result || null); request.onerror = () => reject(request.error); }); }
    catch (_) { return null; }
  }
  async function storeMedia(value, item) {
    if (!cacheDB) return;
    try { await new Promise((resolve, reject) => { const transaction = cacheDB.transaction('media', 'readwrite'); transaction.objectStore('media').put(item, cacheKey(value)); transaction.oncomplete = resolve; transaction.onerror = transaction.onabort = () => reject(transaction.error); }); }
    catch (_) { warning = 'O navegador não guardou a mídia para a próxima visita. A cópia online permanece disponível.'; }
  }
  function register(value, item) {
    if (!urls.has(value)) urls.set(value, root.URL.createObjectURL(item.blob));
    assets.set(value, item); return item;
  }
  async function base64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return root.btoa(binary);
  }
  function decode(data, type) {
    if (typeof data !== 'string' || !data.length || !/^[a-z0-9+/]+={0,2}$/i.test(data) || data.length % 4) fail('Uma mídia compartilhada contém dados inválidos.');
    const binary = root.atob(data), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new root.Blob([bytes], { type });
  }
  function pathFor(slot, type) { return 'assets/firebase/' + slot + '.' + EXT[type]; }
  async function loadMedia(value) {
    if (assets.has(value)) return assets.get(value);
    if (!FILE.test(value)) fail('Caminho de mídia compartilhada inválido.');
    if (mediaRequests.has(value)) return mediaRequests.get(value);
    const loading = (async () => {
      const cached = await cachedMedia(value);
      if (cached?.blob instanceof root.Blob && TYPES.has(cached.type) && cached.blob.size === cached.size) return register(value, cached);
      if (!db) fail('O Firebase ainda não está disponível para abrir esta mídia.');
      const slot = value.match(FILE)[1], record = snapshotValue(await deadline(SDK.get(readRef('media/' + slot)), 25000));
      if (!record || !TYPES.has(record.type) || pathFor(slot, record.type) !== value || !Number.isSafeInteger(record.size) || record.size <= 0 || record.size > (slot.startsWith('m') ? MAX_IMAGE : MAX_AUDIO) || typeof record.data !== 'string' || record.data.length > Math.ceil(record.size / 3) * 4) fail('Uma mídia não está disponível ou excede o limite do projeto gratuito.');
      const blob = decode(record.data, record.type);
      if (blob.size !== record.size) fail('O tamanho da mídia compartilhada não corresponde ao registro.');
      const item = { blob, type: record.type, name: String(record.name || slot), size: record.size };
      register(value, item); await storeMedia(value, item); return item;
    })();
    mediaRequests.set(value, loading);
    try { return await loading; } finally { mediaRequests.delete(value); }
  }
  async function prepareMedia(project) {
    const pendingMedia = [...walk(project, value => /^assets\/firebase\//i.test(value) && !publishedAssets.has(value))];
    // Três leituras por vez; nunca escutar/listar a coleção de mídias.
    for (let i = 0; i < pendingMedia.length; i += 3) await Promise.all(pendingMedia.slice(i, i + 3).map(loadMedia));
  }
  function envelope(value) {
    if (!value || !Number.isSafeInteger(value.revision) || value.revision < 1 || typeof value.projectJson !== 'string' || value.projectJson.length > MAX_JSON) fail('O projeto compartilhado recebido é inválido.');
    let candidate; try { candidate = JSON.parse(value.projectJson); } catch (_) { fail('A configuração compartilhada não contém JSON válido.'); }
    return { ...value, content: local.validate(candidate) };
  }
  async function cache(project) {
    try { await local.save(project); }
    catch (_) { warning = 'A versão online foi confirmada; este navegador não conseguiu guardar uma cópia local.'; }
  }
  async function adopt(value) {
    const checked = envelope(value); await prepareMedia(checked.content);
    content = clone(checked.content); revision = checked.revision; updatedAt = checked.updatedAt || null;
    root.PROPOSAL_CONTENT = clone(content);
    pending = Number.isSafeInteger(pending) && pending > checked.revision ? pending : null;
    connected = true;
    await cache(content); paint(); return clone(content);
  }
  async function readCurrent() { return snapshotValue(await deadline(SDK.get(readRef('current')))); }
  async function readIndex() {
    if (!canEdit() || !db) return null;
    const value = snapshotValue(await deadline(SDK.get(readRef('mediaIndex'))));
    mediaIndex = value && typeof value === 'object' ? value : {}; paint(); return mediaIndex;
  }
  async function setUser(next) {
    const generation = ++identityGeneration, identity = next || null;
    user = identity; identityAuthorized = false; permissionRejected = false; mediaIndex = null; paint();
    if (!identity || !authUsable) return;
    let allowed = Boolean(ownerEmail && identity.emailVerified === true && normalizedEmail(identity.email) === ownerEmail);
    if (adminMode && identity.uid === adminLogin.uid) {
      try {
        // O alias e o e-mail público não concedem permissão. O token precisa do UID e da claim booleana.
        const token = SDK.getIdTokenResult ? await SDK.getIdTokenResult(identity) : await identity.getIdTokenResult?.();
        allowed ||= token?.claims?.[adminLogin.claim] === true;
      } catch (error) {
        if (generation === identityGeneration && user === identity) { warning = errorMessage(error); paint(); }
      }
    }
    // Uma consulta de token anterior ao logout ou à troca de conta nunca pode reabrir a edição.
    if (generation !== identityGeneration || user !== identity || auth.currentUser !== identity) return;
    identityAuthorized = allowed; paint();
    if (canEdit() && initialized) try { await readIndex(); } catch (error) { warning = errorMessage(error); paint(); }
  }
  async function initialize() {
    await local.ready; content = clone(local.getCurrent());
    cacheDB = await openCache();
    try {
      if (!SDK || !CONFIG.firebaseConfig || !/^[a-z0-9_-]+$/i.test(namespace) || !(ownerEmail || adminMode)) fail('A conexão Firebase desta publicação ainda não foi configurada.');
      app = SDK.initializeApp(CONFIG.firebaseConfig, 'RHWrapped2026');
      auth = SDK.getAuth(app); db = SDK.getDatabase(app);
      try { await SDK.setPersistence(auth, SDK.browserSessionPersistence); }
      catch (_) {
        authMemory = true;
        if (SDK.inMemoryPersistence) {
          try { await SDK.setPersistence(auth, SDK.inMemoryPersistence); }
          catch (_) { authUsable = false; }
        } else authUsable = false;
        warning = authUsable ? 'O navegador bloqueou a sessão persistente; o acesso será temporário.' : 'O navegador bloqueou o armazenamento de login. A visualização pública continua disponível.';
      }
      const observeIdentity = SDK.onIdTokenChanged || SDK.onAuthStateChanged;
      observeIdentity(auth, next => { setUser(next); }, error => { setUser(null); warning = errorMessage(error); paint(); });
      SDK.onValue(SDK.ref(db, '.info/connected'), snapshot => {
        const wasConnected = transportConnected; transportConnected = snapshotValue(snapshot) === true; paint();
        if (initialized && transportConnected && !wasConnected && !busy) latest(false);
      });
      await adopt(await readCurrent());
    } catch (error) {
      connected = false; warning = errorMessage(error);
      try { await prepareMedia(content); } catch (_) { /* Offline: usar somente os blobs que já estiverem disponíveis. */ }
      root.PROPOSAL_CONTENT = clone(content);
    }
    initialized = true; mount();
    if (db) SDK.onValue(readRef('current/revision'), snapshot => {
      const next = snapshotValue(snapshot);
      if (Number.isSafeInteger(next) && next !== revision) { pending = next; paint(); if (!busy) latest(false); }
    }, error => { connected = false; warning = errorMessage(error); paint(); });
    if (canEdit()) readIndex().catch(error => { warning = errorMessage(error); paint(); });
    paint(); return clone(content);
  }
  function requireEditor() {
    if (!canEdit()) fail(adminMode ? 'Entre com o usuário autorizado para salvar.' : 'Entre com a conta autorizada e confirme o e-mail para salvar.');
    if (!connected || !transportConnected) fail('Sem conexão: o rascunho continua aberto. Reconecte antes de salvar online.');
    if (pending != null) fail('Há uma versão mais recente. Exporte seu rascunho e atualize antes de salvar.');
  }
  function uploadType(file) {
    const aliases = { 'image/jpg': 'image/jpeg', 'audio/mp3': 'audio/mpeg', 'audio/x-wav': 'audio/wav', 'audio/x-m4a': 'audio/mp4', 'audio/x-flac': 'audio/flac' };
    return aliases[file.type] || file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', aac: 'audio/aac' })[String(file.name || '').split('.').pop().toLowerCase()];
  }
  async function imageBitmap(file) {
    if (root.createImageBitmap) return root.createImageBitmap(file, { imageOrientation: 'from-image' });
    const url = root.URL.createObjectURL(file), image = new root.Image();
    try { await deadline(new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Não foi possível abrir esta imagem.')); image.src = url; })); return image; }
    finally { root.URL.revokeObjectURL(url); }
  }
  async function optimizeImage(file) {
    if (!file.size || file.size > 25 * 1024 * 1024) fail('Selecione uma imagem de até 25 MB. A cópia online será otimizada.');
    const image = await imageBitmap(file), width = image.width || image.naturalWidth, height = image.height || image.naturalHeight;
    if (!width || !height) fail('A imagem não tem dimensões válidas.');
    const canvas = doc.createElement('canvas'), context = canvas.getContext('2d');
    if (!context) { image.close?.(); fail('O navegador não conseguiu otimizar a imagem.'); }
    let scale = Math.min(1, 1600 / Math.max(width, height)), result;
    try {
      for (let attempt = 0; attempt < 10; attempt++) {
        canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const quality = Math.max(0.48, 0.86 - attempt * 0.07);
        result = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (!result || result.type !== 'image/webp') result = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (result && result.size <= MAX_IMAGE) return result;
        scale *= 0.83;
      }
      fail('Não foi possível reduzir esta imagem para 300 KB. Escolha uma cópia menor.');
    } finally { image.close?.(); canvas.width = canvas.height = 1; }
  }
  function denied(error) { return /permission[_-]denied|unauthorized/i.test(String(error?.code || '')); }
  function rejectWrite(error) {
    if (denied(error)) permissionRejected = true;
    warning = errorMessage(error); paint();
  }
  async function upload(file, options = {}) {
    requireEditor();
    const type = uploadType(file), image = type?.startsWith('image/');
    if (!TYPES.has(type) || options.kind === 'image' && !image || options.kind === 'audio' && image) fail('Escolha uma imagem ou um áudio no formato solicitado.');
    if (!file.size) fail('O arquivo está vazio.');
    if (!image && file.size > MAX_AUDIO) fail('No plano gratuito, o novo áudio precisa ter até 5 MiB. Prepare uma cópia menor; o site não converte áudio automaticamente.');
    const blob = image ? await optimizeImage(file) : file.type === type ? file : new root.Blob([file], { type });
    const record = { type: blob.type, name: String(file.name || 'Arquivo').slice(0, 200), size: blob.size, data: await base64(blob), createdAt: Date.now() };
    for (let attempt = 0; attempt < 3; attempt++) {
      const index = await readIndex();
      const slots = image ? Array.from({ length: 100 }, (_, i) => 'm' + String(i).padStart(3, '0')) : ['a0', 'a1'];
      const slot = slots.find(value => !own(index, value));
      if (!slot) fail(image ? 'O limite gratuito de 100 novas imagens foi atingido. Os arquivos já enviados permanecem disponíveis.' : 'Os dois espaços de novos áudios já foram usados. Os áudios existentes continuam disponíveis.');
      const patch = { ['media/' + slot]: record, ['mediaIndex/' + slot]: true };
      try {
        await SDK.update(readRef(''), patch);
        mediaIndex = { ...(mediaIndex || {}), [slot]: true };
        const token = pathFor(slot, record.type), item = { blob, name: record.name, type: record.type, size: record.size };
        register(token, item); await storeMedia(token, item); paint();
        return { token, url: urls.get(token), name: item.name, type: item.type, size: item.size };
      } catch (error) {
        if (denied(error)) {
          const fresh = await readIndex().catch(() => null);
          if (fresh && own(fresh, slot) && attempt < 2) continue;
        }
        rejectWrite(error); throw new Error(errorMessage(error));
      }
    }
    fail('Outra pessoa enviou arquivos ao mesmo tempo. Tente novamente; o rascunho foi preservado.');
  }
  async function publishLocalUploads(project) {
    if (!walk(project, value => UPLOAD.test(value)).size) return project;
    const exported = await local.exportProject({ content: project, download: false }), map = new Map();
    for (const item of exported.assets) {
      const blob = decode(item.data, item.type); blob.name = item.name;
      map.set(item.token, (await upload(blob)).token);
    }
    return replace(project, map);
  }
  async function saveShared(input) {
    await facade.ready; requireEditor();
    const project = local.validate(input), baseRevision = revision; busy = true; paint();
    try {
      const candidate = local.validate(await publishLocalUploads(project)); await prepareMedia(candidate);
      const projectJson = JSON.stringify(candidate);
      if (new root.TextEncoder().encode(projectJson).length > MAX_JSON) fail('A configuração excedeu 2 MiB. Reduza textos/cenas; mídias devem permanecer em arquivos separados.');
      const proposed = { revision: baseRevision + 1, projectJson, updatedAt: Date.now(), updatedBy: 'Conta autorizada' };
      const result = await SDK.runTransaction(readRef('current'), previous => {
        if (previous && previous.revision !== baseRevision) return;
        return proposed;
      }, { applyLocally: false });
      if (!result.committed) {
        const latestValue = snapshotValue(result.snapshot); pending = latestValue?.revision || 'nova'; paint();
        fail('Outra pessoa salvou uma versão mais recente. Seu rascunho foi preservado; exporte e atualize antes de salvar.');
      }
      return await adopt(snapshotValue(result.snapshot));
    } catch (error) { rejectWrite(error); throw new Error(errorMessage(error)); }
    finally { busy = false; paint(); }
  }
  async function addMedia(file, options = {}) {
    await facade.ready;
    if (!canEdit()) fail(adminMode ? 'Entre com o usuário autorizado para enviar arquivos.' : 'Entre com a conta autorizada e confirme o e-mail para enviar arquivos.');
    if (!connected || !transportConnected) { warning = 'O arquivo fica somente neste navegador até a conexão voltar e você salvar online.'; paint(); return local.addMedia(file, options); }
    return upload(file, options);
  }
  async function exportProject(options = {}) {
    await facade.ready;
    const exported = await local.exportProject({ content: options.content || content, download: false }), map = new Map();
    for (const value of walk(exported.content, item => FILE.test(item))) {
      const item = await loadMedia(value);
      const token = 'upload:' + (root.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
      exported.assets.push({ token, name: item.name, type: item.type, size: item.size, data: await base64(item.blob) }); map.set(value, token);
    }
    exported.content = replace(exported.content, map); exported.cloud = { provider: 'firebase', revision, updatedAt };
    if (options.download !== false) {
      const url = root.URL.createObjectURL(new root.Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' }));
      const anchor = doc.createElement('a'); anchor.href = url; anchor.download = 'celebrar-quem-somos-projeto.json'; doc.body.append(anchor); anchor.click(); anchor.remove(); root.setTimeout(() => root.URL.revokeObjectURL(url), 30000);
    }
    return exported;
  }
  async function importProject(file) {
    await facade.ready; requireEditor(); const previous = clone(content); busy = true; paint();
    try { return await saveShared(await local.importProject(file)); }
    catch (error) { content = previous; root.PROPOSAL_CONTENT = clone(previous); await cache(previous); paint(); throw error; }
    finally { busy = false; paint(); }
  }
  async function latest(manual) {
    if (refreshing || busy || !db) return;
    if (manual && editorOpen() && await root.ProposalEditor.close() === false) return;
    refreshing = true; paint();
    try {
      const remote = envelope(await readCurrent()); connected = true;
      if (remote.revision !== revision) {
        if (!manual && (editorOpen() || clipPlaying())) { pending = remote.revision; paint(); return; }
        savePreview(); await adopt(remote); root.location.reload();
      } else { pending = null; paint(); }
    } catch (error) { connected = false; warning = errorMessage(error); paint(); }
    finally { refreshing = false; paint(); }
  }
  function announceLogin(message, error = false) { loginMessage.textContent = message; loginMessage.classList.toggle('pf-error', error); }
  async function authOperation(operation) {
    if (authBusy) return; authBusy = true; paint();
    try { if (!auth) fail('O Firebase desta publicação ainda não está disponível.'); if (!authUsable) fail('O navegador bloqueou o login. Habilite o armazenamento da sessão ou use outro navegador; a visualização pública continua disponível.'); await operation(); }
    catch (error) { announceLogin(errorMessage(error), true); }
    finally { passwordInput.value = ''; authBusy = false; paint(); }
  }
  function accountEmail() {
    const email = normalizedEmail(emailInput.value);
    if (adminMode) {
      if (email === adminLogin.username) return adminLogin.email;
      if (ownerEmail && email === ownerEmail) return ownerEmail;
      fail('Use o usuário autorizado para este projeto ou o e-mail corporativo autorizado.');
    }
    if (!email || email !== ownerEmail) fail('Use o e-mail autorizado para este projeto: ' + ownerEmail);
    return email;
  }
  function password() { if (passwordInput.value.length < 6) fail('Preencha a senha, com pelo menos seis caracteres.'); return passwordInput.value; }
  async function refreshIdentity() {
    if (!auth.currentUser) fail('Entre na sua conta primeiro.');
    const current = auth.currentUser;
    if (SDK.reload) await SDK.reload(current); else await current.reload();
    if (SDK.getIdToken) await SDK.getIdToken(current, true); else await current.getIdToken(true);
    if (auth.currentUser !== current) return auth.currentUser;
    await setUser(auth.currentUser); return auth.currentUser;
  }
  async function openLogin() {
    if (!login) return;
    root.RHProposal?.pause?.(); loginPreviouslyFocused = doc.activeElement;
    if (doc.fullscreenElement) try { await doc.exitFullscreen(); } catch (_) { /* O diálogo usa a camada superior. */ }
    emailInput.value = adminMode ? normalizedEmail(user?.email) === ownerEmail && ownerEmail ? ownerEmail : adminLogin.username : user?.email || ownerEmail; passwordInput.value = ''; paint();
    login.hidden = false; if (login.showModal) login.showModal(); else login.setAttribute('open', '');
    announceLogin(canEdit() ? 'Sua conta está autorizada. Feche para abrir EDIÇÃO.' : storageMessage()); emailInput.focus();
  }
  function closeLogin() {
    if (authBusy) return;
    passwordInput.value = ''; if (login.close && login.open) login.close(); else { login.hidden = true; login.removeAttribute('open'); }
    loginPreviouslyFocused?.focus?.();
  }
  function element(tag, className, text) { const node = doc.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; }
  function mountLogin() {
    login = element('dialog', 'pf-login'); login.id = 'proposal-firebase-login'; login.setAttribute('aria-label', 'Entrar para editar a apresentação');
    const header = element('header', 'pf-login-header'); header.append(element('p', 'pf-eyebrow', 'EDIÇÃO COMPARTILHADA'), element('h1', '', 'Seu acesso ao projeto'));
    const account = element('p', 'pf-account'); account.dataset.pfAccount = '';
    const emailLabel = element('label', '', adminMode ? 'Usuário' : 'E-mail autorizado'); emailInput = element('input', 'pf-input'); emailInput.type = adminMode ? 'text' : 'email'; emailInput.autocomplete = 'username'; emailInput.id = 'pf-email'; emailLabel.htmlFor = emailInput.id;
    const passwordLabel = element('label', '', 'Senha'); passwordInput = element('input', 'pf-input'); passwordInput.type = 'password'; passwordInput.autocomplete = 'current-password'; passwordInput.id = 'pf-password'; passwordInput.minLength = 6; passwordLabel.htmlFor = passwordInput.id;
    const fields = element('div', 'pf-fields'); fields.append(emailLabel, emailInput, passwordLabel, passwordInput);
    const actions = element('div', 'pf-actions');
    const button = (text, action, className = '') => { const node = element('button', 'pf-button ' + className, text); node.type = 'button'; node.addEventListener('click', () => authOperation(action)); loginActions.push(node); return node; };
    actions.append(button('Entrar', async () => { const email = accountEmail(), secret = password(); try { const result = await SDK.signInWithEmailAndPassword(auth, email, secret); if (adminMode) await setUser(result?.user || auth.currentUser); else await refreshIdentity(); announceLogin(canEdit() ? 'Acesso autorizado. Feche este painel e use EDIÇÃO.' : adminMode ? 'Conta conectada, mas sem permissão de edição. Entre novamente com o usuário autorizado.' : 'Conta conectada. Confirme seu e-mail para liberar a edição.'); } finally { passwordInput.value = ''; } }, 'pf-primary'));
    if (!adminMode) {
    actions.append(button('Criar meu acesso', async () => { const email = accountEmail(), secret = password(); try { await SDK.createUserWithEmailAndPassword(auth, email, secret); await setUser(auth.currentUser); announceLogin('Acesso criado. Use Enviar confirmação de e-mail e abra a mensagem recebida.'); } finally { passwordInput.value = ''; } }));
    const send = button('Enviar confirmação de e-mail', async () => { if (!auth.currentUser) fail('Entre na conta primeiro.'); await SDK.sendEmailVerification(auth.currentUser); announceLogin('Confirmação solicitada. Abra a mensagem do Firebase e confirme o e-mail.'); }); send.dataset.pfVerifiedAction = ''; actions.append(send);
    const verify = button('Já confirmei meu e-mail', async () => { await refreshIdentity(); announceLogin(canEdit() ? 'E-mail confirmado. A edição está liberada.' : 'A confirmação ainda não apareceu. Confira o link recebido e tente novamente.'); }); verify.dataset.pfVerifiedAction = ''; actions.append(verify);
    actions.append(button('Redefinir senha', async () => { const email = accountEmail(); await SDK.sendPasswordResetEmail(auth, email); announceLogin('Redefinição solicitada. Confira a caixa de entrada e o spam desse e-mail.'); }));
    }
    const out = button('Sair / trocar conta', async () => { await SDK.signOut(auth); await setUser(null); passwordInput.value = ''; announceLogin('Conta desconectada. A apresentação permanece disponível para visualizar.'); }); out.dataset.pfSignout = ''; actions.append(out);
    loginMessage = element('p', 'pf-message'); loginMessage.setAttribute('role', 'status'); loginMessage.setAttribute('aria-live', 'polite');
    const close = element('button', 'pf-button pf-close', 'Fechar'); close.type = 'button'; close.addEventListener('click', closeLogin); loginActions.push(close);
    login.append(header, account, fields, actions, loginMessage, close); doc.body.append(login);
    login.addEventListener('cancel', event => { event.preventDefault(); closeLogin(); });
    login.addEventListener('keydown', event => { event.stopPropagation(); });
  }
  function onlineText(node) {
    const replacements = [
      ['· EDIÇÃO LOCAL', '· EDIÇÃO ONLINE'],
      ['Edição local. Nada muda no palco até Salvar e aplicar.', 'Edição online. Salvar e aplicar atualiza a apresentação compartilhada.'],
      ['Projeto salvo neste navegador. Aplicando à apresentação…', 'Versão compartilhada confirmada no Firebase. Aplicando à apresentação…'],
      ['Trocas e novas imagens importadas ficam guardadas localmente, sem envio para um servidor.', 'Novas imagens são otimizadas e salvas no Firebase. Limite gratuito: 100 novas imagens e dois novos áudios; arquivos enviados são preservados.'],
      ['substituirá a configuração salva neste navegador', 'substituirá a versão compartilhada online'],
      ['Restaurar a base original desta pasta?', 'Restaurar a base publicada deste projeto?'],
      ['— caminho local', '— caminho do arquivo']
    ];
    if (node.nodeType === 3) { let value = node.nodeValue; replacements.forEach(([before, after]) => { value = value.split(before).join(after); }); if (value !== node.nodeValue) node.nodeValue = value; }
    else if (node.childNodes) Array.from(node.childNodes).forEach(onlineText);
  }
  function mount() {
    if (!doc?.body || bar) return;
    bar = element('div', 'pf-online'); bar.id = 'proposal-firebase-status'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
    statusLabel = element('span'); refreshButton = element('button'); refreshButton.type = 'button'; accountButton = element('button'); accountButton.type = 'button';
    refreshButton.addEventListener('click', () => latest(true)); accountButton.addEventListener('click', openLogin); bar.append(statusLabel, refreshButton, accountButton); (doc.querySelector('.p-header') || doc.body).append(bar);
    mountLogin();
    doc.addEventListener('keydown', event => {
      if (!canEdit() && event.key?.toLowerCase() === 'e' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.target?.closest?.('input,textarea,select,[contenteditable],dialog')) { event.preventDefault(); event.stopImmediatePropagation(); openLogin(); }
    }, true);
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden && pending != null) latest(false); });
    root.addEventListener('offline', () => { transportConnected = false; paint(); });
    root.addEventListener('online', () => { if (db) latest(false); });
    if (root.MutationObserver) new root.MutationObserver(records => {
      for (const mutation of records) {
        if (mutation.type === 'characterData') { if (mutation.target.parentElement?.closest('#proposal-editor')) onlineText(mutation.target); }
        else for (const node of mutation.addedNodes) if (node.id === 'proposal-editor' || node.parentElement?.closest('#proposal-editor')) onlineText(node);
      }
    }).observe(doc.body, { childList: true, subtree: true, characterData: true });
    paint();
  }
  const facade = {
    firebase: true, ready: null, clone, validate: local.validate,
    getCurrent: () => clone(content || local.getCurrent()), getDefaults: local.getDefaults,
    save: project => serial(() => saveShared(project)), reset: () => serial(() => saveShared(local.getDefaults())),
    addMedia, removeMedia: async () => false, exportProject,
    importProject: file => serial(() => importProject(file)),
    resolveMedia(value) {
      if (typeof value === 'string' && /^assets\/firebase\//i.test(value)) return FILE.test(value) ? urls.get(value) || (publishedAssets.has(value) ? value : '') : '';
      return local.resolveMedia(value);
    },
    getMediaInfo(value) { const item = assets.get(value); return item ? { token: value, name: item.name, type: item.type, size: item.size } : local.getMediaInfo(value); },
    getStorageInfo() { const quota = counts(); return { mode: connected && transportConnected ? 'firebase' : 'offline', persistent: connected, authPersistence: authMemory ? 'memory' : 'session', authenticated: Boolean(user), canEdit: canEdit(), revision, pendingRevision: pending, updatedAt, mediaCount: quota.images + quota.audio, imageSlotsRemaining: 100 - quota.images, audioSlotsRemaining: 2 - quota.audio, message: storageMessage() }; },
    refresh: () => latest(true), openLogin
  };
  root.ProposalWorkspace = facade;
  if (doc?.body) { doc.body.dataset.proposalFirebaseEditable = 'false'; const edit = doc.getElementById('p-edit'); if (edit) edit.hidden = true; }
  facade.ready = initialize();
})(window);
