(() => {
  'use strict';

  const WEBP_WORKER_URL = new URL('./vendor/webp/worker.mjs?v=27.1', document.currentScript?.src || location.href);
  const CONFIG_KEY = 'prive-admin-supabase-config-v1';
  const DEFAULT_CONFIG = Object.freeze({
    url: 'https://uqjrotqqquorsagwiara.supabase.co',
    publishableKey: 'sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP'
  });
  const SESSION_KEY = 'prive-portal-session-v1';
  const state = {
    cycles: [],
    history: [],
    catalog: [],
    catalogSearch: '',
    catalogFilter: 'all',
    filter: 'orders',
    cycleSearch: '',
    historySearch: '',
    selectedCycle: null,
    selectedOrder: null,
    selectedOrderDetail: null,
    selectedHistoryOrder: null,
    detailOrigin: 'orders',
    session: null,
    config: null,
    pendingPerfumeImage: null,
    pendingPerfumePreviewUrl: null,
    pendingPerfumeImageSource: null,
    removeExistingPerfumeImage: false,
    lastFragranticaImageUrl: null,
    categoryManuallyEdited: false,
    lastAutoCategoryPrefix: null,
    users: [],
    usersSearch: '',
    usersFilter: 'all',
    deliveryCycles: [],
    deliveryItems: [],
    s35Delivery: null,
    selectedDeliveryCycle: null,
    selectedDeliveryRecipient: null,
    deliveryType: 'perfumes',
    deliveryFilter: 'pending',
    deliverySearch: '',
    deliverySelection: new Set(),
    deliveryBatchBusy: false
  };

  const $ = selector => document.querySelector(selector);
  const els = {
    setupView: $('#setupView'), loginView: $('#loginView'), appView: $('#appView'), setupForm: $('#setupForm'),
    setupError: $('#setupError'), projectUrlInput: $('#projectUrlInput'), publishableKeyInput: $('#publishableKeyInput'), loginForm: $('#loginForm'),
    emailInput: $('#emailInput'), passwordInput: $('#passwordInput'), loginBtn: $('#loginBtn'), loginError: $('#loginError'),
    changeConfigBtn: $('#changeConfigBtn'), logoutBtn: $('#logoutBtn'), sessionBadge: $('#sessionBadge'), refreshBtn: $('#refreshBtn'),
    cyclesList: $('#cyclesList'), cyclesCount: $('#cyclesCount'), cycleSearchInput: $('#cycleSearchInput'), newExtraCycleBtn: $('#newExtraCycleBtn'),
    ordersSection: $('#ordersSection'), cyclesSection: $('#cyclesSection'), historySection: $('#historySection'), detailSection: $('#detailSection'),
    historyRefreshBtn: $('#historyRefreshBtn'), historySearchInput: $('#historySearchInput'), historyList: $('#historyList'), historyCount: $('#historyCount'),
    ordersCycleTitle: $('#ordersCycleTitle'), ordersCycleMeta: $('#ordersCycleMeta'), cycleDownloadActions: $('#cycleDownloadActions'),
    extraCycleModal: $('#extraCycleModal'), extraCycleForm: $('#extraCycleForm'), closeExtraCycleModal: $('#closeExtraCycleModal'), extraCycleOrderDay: $('#extraCycleOrderDay'), extraCycleCutoff: $('#extraCycleCutoff'), extraCycleReason: $('#extraCycleReason'), extraCycleError: $('#extraCycleError'), confirmExtraCycleBtn: $('#confirmExtraCycleBtn'),
    ordersList: $('#ordersList'), backToCycles: $('#backToCycles'), backToOrders: $('#backToOrders'), detailTitle: $('#detailTitle'),
    detailMeta: $('#detailMeta'), detailDownloadActions: $('#detailDownloadActions'), detailSummary: $('#detailSummary'),
    detailTableBody: $('#detailTableBody'), nextCycleName: $('#nextCycleName'), nextCycleCutoff: $('#nextCycleCutoff'),
    metricOrders: $('#metricOrders'), metricPerfumes: $('#metricPerfumes'), metricSamples: $('#metricSamples'), toast: $('#toast'), loadingLayer: $('#loadingLayer'),
    catalogSection: $('#catalogSection'), catalogAdminSearchInput: $('#catalogAdminSearchInput'), catalogAvailabilityFilters: $('#catalogAvailabilityFilters'),
    catalogAdminCount: $('#catalogAdminCount'), catalogAdminList: $('#catalogAdminList'), newPerfumeBtn: $('#newPerfumeBtn'),
    perfumeAdminModal: $('#perfumeAdminModal'), closePerfumeAdminModal: $('#closePerfumeAdminModal'), perfumeAdminForm: $('#perfumeAdminForm'), perfumeAdminId: $('#perfumeAdminId'),
    perfumeSourceUrlInput: $('#perfumeSourceUrlInput'), perfumeSourceStatus: $('#perfumeSourceStatus'), fragranticaAutofillBtn: $('#fragranticaAutofillBtn'),
    perfumeDesignerInput: $('#perfumeDesignerInput'), perfumeNameInput: $('#perfumeNameInput'), perfumeCodeInput: $('#perfumeCodeInput'), perfumeCategoryInput: $('#perfumeCategoryInput'),
    perfumeImageInput: $('#perfumeImageInput'), perfumeImagePasteZone: $('#perfumeImagePasteZone'), perfumeImagePasteTitle: $('#perfumeImagePasteTitle'),
    perfumeImagePasteHint: $('#perfumeImagePasteHint'), perfumeImageFilename: $('#perfumeImageFilename'), perfumeImagePreviewWrap: $('#perfumeImagePreviewWrap'),
    perfumeImagePreview: $('#perfumeImagePreview'), perfumeImagePreviewTitle: $('#perfumeImagePreviewTitle'), perfumeImagePreviewHint: $('#perfumeImagePreviewHint'),
    restoreFragranticaImageBtn: $('#restoreFragranticaImageBtn'), removePerfumeImageBtn: $('#removePerfumeImageBtn'),
    perfumeAdminModalTitle: $('#perfumeAdminModalTitle'), perfumeAdminError: $('#perfumeAdminError'), savePerfumeAdminBtn: $('#savePerfumeAdminBtn'),
    usersSection: $('#usersSection'), usersSearchInput: $('#usersSearchInput'), usersRoleFilters: $('#usersRoleFilters'), usersCount: $('#usersCount'), usersList: $('#usersList'), newUserBtn: $('#newUserBtn'),
    userAdminModal: $('#userAdminModal'), closeUserAdminModal: $('#closeUserAdminModal'), userAdminForm: $('#userAdminForm'), userAdminId: $('#userAdminId'), userAdminModalTitle: $('#userAdminModalTitle'),
    userFullNameInput: $('#userFullNameInput'), userAliasInput: $('#userAliasInput'), userEmailInput: $('#userEmailInput'), userPhoneInput: $('#userPhoneInput'), userRoleInput: $('#userRoleInput'), userStatusInput: $('#userStatusInput'),
    userCityInput: $('#userCityInput'), deliveriesSection: $('#deliveriesSection'), deliveriesRefreshBtn: $('#deliveriesRefreshBtn'), deliveryCyclePicker: $('#deliveryCyclePicker'), deliveryWorkspace: $('#deliveryWorkspace'), deliveryCycleTitle: $('#deliveryCycleTitle'), deliveryCycleMeta: $('#deliveryCycleMeta'), deliverySummary: $('#deliverySummary'), deliveryRecipientPicker: $('#deliveryRecipientPicker'), deliveryRecipientWorkspace: $('#deliveryRecipientWorkspace'), backToDeliveryRecipients: $('#backToDeliveryRecipients'), deliveryRecipientTitle: $('#deliveryRecipientTitle'), deliveryRecipientMeta: $('#deliveryRecipientMeta'), deliveryTypeFilters: $('#deliveryTypeFilters'), deliveryPerfumeTabCount: $('#deliveryPerfumeTabCount'), deliverySampleTabCount: $('#deliverySampleTabCount'), deliveryStatusFilters: $('#deliveryStatusFilters'), deliverySearchInput: $('#deliverySearchInput'), deliveryCount: $('#deliveryCount'), deliverySelectionBar: $('#deliverySelectionBar'), deliverySelectionCount: $('#deliverySelectionCount'), selectAllDeliveryBtn: $('#selectAllDeliveryBtn'), clearDeliverySelectionBtn: $('#clearDeliverySelectionBtn'), markSelectedDeliveredBtn: $('#markSelectedDeliveredBtn'), deliveryList: $('#deliveryList'), archiveDeliveryCycleBtn: $('#archiveDeliveryCycleBtn'), createPasswordField: $('#createPasswordField'), userPasswordInput: $('#userPasswordInput'), userAdminError: $('#userAdminError'), saveUserAdminBtn: $('#saveUserAdminBtn'),
    passwordAdminModal: $('#passwordAdminModal'), closePasswordAdminModal: $('#closePasswordAdminModal'), passwordAdminForm: $('#passwordAdminForm'), passwordUserId: $('#passwordUserId'), passwordUserLabel: $('#passwordUserLabel'), passwordNewInput: $('#passwordNewInput'), passwordConfirmInput: $('#passwordConfirmInput'), passwordAdminError: $('#passwordAdminError'),
    orderMoveModal: $('#orderMoveModal'), closeOrderMoveModal: $('#closeOrderMoveModal'), orderMoveForm: $('#orderMoveForm'), orderMoveMeta: $('#orderMoveMeta'), orderMoveCycleSelect: $('#orderMoveCycleSelect'), orderMoveReasonInput: $('#orderMoveReasonInput'), orderMoveError: $('#orderMoveError'), confirmOrderMoveBtn: $('#confirmOrderMoveBtn'),
    orderRestoreModal: $('#orderRestoreModal'), closeOrderRestoreModal: $('#closeOrderRestoreModal'), orderRestoreForm: $('#orderRestoreForm'), orderRestoreMeta: $('#orderRestoreMeta'), orderRestoreCycleSelect: $('#orderRestoreCycleSelect'), orderRestoreReasonInput: $('#orderRestoreReasonInput'), orderRestoreError: $('#orderRestoreError'), confirmOrderRestoreBtn: $('#confirmOrderRestoreBtn')
  };

  const safeJson = value => { try { return JSON.parse(value); } catch { return null; } };
  const readStored = key => safeJson(localStorage.getItem(key));
  const saveStored = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const clearStored = key => localStorage.removeItem(key);
  const configReady = config => Boolean(config?.url && config?.publishableKey);

  function setLoading(on, text = 'Procesando…') {
    els.loadingLayer.hidden = !on;
    els.loadingLayer.querySelector('span').textContent = text;
  }

  function toast(message, isError = false) {
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', isError);
    els.toast.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { els.toast.hidden = true; }, 3500);
  }

  function normalizeProjectUrl(value) {
    const raw = String(value || '').trim().replace(/^['"]|['"]$/g, '');
    if (!raw) throw new Error('Ingresa la Project URL de Supabase.');
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error('La Project URL no tiene un formato válido.'); }
    if (parsed.protocol !== 'https:') throw new Error('La Project URL debe comenzar con https://');
    if (!parsed.hostname.endsWith('.supabase.co')) throw new Error('Usa la Project URL del proyecto, con dominio .supabase.co.');
    if (parsed.username || parsed.password || parsed.port) throw new Error('La Project URL contiene datos adicionales no válidos.');
    return parsed.origin;
  }

  function validatePublishableKey(value) {
    const key = String(value || '').trim();
    if (!key) throw new Error('Ingresa la Publishable key.');
    if (/service_role|secret/i.test(key)) throw new Error('No uses una Secret key ni service_role en el navegador.');
    if (!(key.startsWith('sb_publishable_') || key.startsWith('eyJ'))) {
      throw new Error('La clave no parece una Publishable key válida.');
    }
    return key;
  }

  function friendlyNetworkError(error) {
    const message = String(error?.message || error || '');
    if (/failed to fetch|networkerror|load failed/i.test(message)) {
      return new Error('No se pudo conectar con Supabase. Revisa la Project URL, tu conexión a internet y vuelve a intentar.');
    }
    if (/invalid path specified|invalid url/i.test(message)) {
      return new Error('La Project URL no es válida. Usa únicamente https://TU-PROYECTO.supabase.co');
    }
    return error instanceof Error ? error : new Error(message || 'Ocurrió un error inesperado.');
  }

  function authHeaders(token = state.session?.access_token) {
    return { apikey: state.config.publishableKey, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    }).format(date);
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[char]));
  }

  async function request(path, { method = 'GET', body, token = state.session?.access_token, headers = {} } = {}) {
    try {
      return await fetch(`${state.config.url}${path}`, {
        method,
        headers: { ...authHeaders(token), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
    } catch (error) {
      throw friendlyNetworkError(error);
    }
  }

  async function refreshSessionIfNeeded() {
    if (!state.session?.refresh_token) return false;
    const expiresAt = Number(state.session.expires_at || 0) * 1000;
    if (state.session.access_token && expiresAt - Date.now() > 60_000) return true;
    try {
      const res = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', token: null, body: { refresh_token: state.session.refresh_token } });
      if (!res.ok) return false;
      const data = await res.json();
      state.session = { ...data, expires_at: data.expires_at || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600) };
      saveStored(SESSION_KEY, state.session);
      return true;
    } catch { return false; }
  }

  async function ensureSession() {
    if (!state.session?.access_token) return false;

    try {
      let res = await request('/auth/v1/user', {
        method: 'GET',
        token: state.session.access_token
      });

      if (res.ok) {
        const user = await res.json().catch(() => null);
        if (user) state.session.user = user;
        saveStored(SESSION_KEY, state.session);
        return true;
      }

      if (res.status === 401 && state.session?.refresh_token) {
        const refreshed = await refreshSessionIfNeeded();
        if (refreshed) {
          res = await request('/auth/v1/user', {
            method: 'GET',
            token: state.session.access_token
          });
          if (res.ok) {
            const user = await res.json().catch(() => null);
            if (user) state.session.user = user;
            saveStored(SESSION_KEY, state.session);
            return true;
          }
        }
      }
    } catch {}

    state.session = null;
    clearStored(SESSION_KEY);
    return false;
  }

  function showView(name) {
    if (els.setupView) els.setupView.hidden = name !== 'setup';
    els.loginView.hidden = name !== 'login';
    els.appView.hidden = name !== 'app';
    els.logoutBtn.hidden = name !== 'app';
    els.sessionBadge.hidden = name !== 'app';
    $('#appMenuBtn').hidden = name !== 'app';
    $('#appAccountBtn').hidden = name !== 'app';
    if (name !== 'app' && $('#appMenu').open) $('#appMenu').close();
  }

  function showPanelSection(name) {
    $('#homeSection').hidden = name !== 'home';
    $('#accountSection').hidden = name !== 'account';
    if ($('#appMenu').open) $('#appMenu').close();
    const titles = {home:'ADMINISTRACIÓN', account:'MI CUENTA', cycles:'PEDIDOS', orders:'PEDIDOS', detail:'PEDIDO', history:'HISTORIAL', catalog:'CATÁLOGO', users:'DISTRIBUIDORES', deliveries:'ENTREGAS', analytics:'ESTADÍSTICAS'};
    $('#appTitle').textContent = titles[name] || 'ADMINISTRACIÓN';
    $('#analyticsSection').hidden = name !== 'analytics';
    els.cyclesSection.hidden = name !== 'cycles';
    els.historySection.hidden = name !== 'history';
    els.catalogSection.hidden = name !== 'catalog';
    els.usersSection.hidden = name !== 'users';
    els.deliveriesSection.hidden = name !== 'deliveries';
    els.ordersSection.hidden = name !== 'orders';
    els.detailSection.hidden = name !== 'detail';
    document.querySelectorAll('[data-panel-view]').forEach(button => {
      const active = button.dataset.panelView === name ||
        (button.classList.contains('s29-tab') && button.dataset.panelView === 'account' && ['analytics','users','catalog','home','cycles','orders','detail','history'].includes(name));
      button.classList.toggle('is-active', active);
      if (button.classList.contains('s29-tab')) {
        if (active) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    });
  }

  async function login(email, password) {
    try {
      const res = await request('/auth/v1/token?grant_type=password', { method: 'POST', token: null, body: { email, password } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 400 && /invalid login credentials/i.test(data?.msg || data?.message || '')) {
          throw new Error('Correo o contraseña incorrectos.');
        }
        throw new Error(data?.msg || data?.message || 'No fue posible iniciar sesión.');
      }
      state.session = { ...data, expires_at: data.expires_at || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600) };
      saveStored(SESSION_KEY, state.session);
      return data;
    } catch (error) {
      throw friendlyNetworkError(error);
    }
  }

  async function verifyAdminProfile() {
    if (!state.session?.user?.id) throw new Error('No se pudo identificar la cuenta administrativa.');
    const userId = encodeURIComponent(state.session.user.id);
    const res = await request(`/rest/v1/profiles?id=eq.${userId}&select=role,status,alias,full_name`, { method: 'GET' });
    const data = await res.json().catch(() => []);
    if (!res.ok) throw new Error(data?.message || 'No fue posible verificar el perfil administrativo.');
    const profile = Array.isArray(data) ? data[0] : null;
    if (!profile || profile.role !== 'admin' || profile.status !== 'active') {
      throw new Error('Esta cuenta no tiene acceso administrativo activo.');
    }
    const adminName = profile.alias || profile.full_name || 'Administrador';
    $('#appGreeting').textContent = 'Hola, ' + adminName;
    $('#appProfileName').textContent = adminName;
    $('#appMenuName').textContent = adminName;
    return true;
  }

  async function rpc(name, args = {}) {
    if (!(await ensureSession())) throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    const res = await request(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const message = data?.message || data?.hint || `Error ${res.status}`;
      if (res.status === 401) {
        state.session = null;
        clearStored(SESSION_KEY);
        window.location.replace('../portal/');
      }
      throw Object.assign(new Error(message), { code: data?.code });
    }
    return data;
  }


  async function edgeFunction(name, payload, { expect = 'json' } = {}) {
    if (!(await ensureSession())) throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
    let res;
    try {
      res = await fetch(`${state.config.url}/functions/v1/${name}`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      });
    } catch (error) {
      throw friendlyNetworkError(error);
    }
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.error || data?.message || `Error ${res.status} en ${name}`);
    }
    if (expect === 'blob') return await res.blob();
    return await res.json();
  }

  function sourceUrlValue() {
    return String(els.perfumeSourceUrlInput?.value || '').trim();
  }

  function updateSourceStatus(mode = null) {
    if (!els.perfumeSourceStatus) return;
    const hasUrl = Boolean(sourceUrlValue());
    els.perfumeSourceStatus.classList.toggle('is-linked', hasUrl && mode !== 'loading');
    els.perfumeSourceStatus.classList.toggle('is-loading', mode === 'loading');
    els.perfumeSourceStatus.textContent = mode === 'loading' ? 'LEYENDO…' : (hasUrl ? 'URL VINCULADA' : 'SIN URL');
    if (els.restoreFragranticaImageBtn) els.restoreFragranticaImageBtn.hidden = !hasUrl;
  }

  function catalogImageUrl(row) {
    const raw = String(row?.image_url || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    return new URL(`../${raw.replace(/^\/+/, '')}`, window.location.href).href;
  }

  function catalogStatusLabel(value) {
    return value === 'out_of_stock' ? 'AGOTADO' : 'DISPONIBLE';
  }

  function normalizeSearch(value) {
    return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function searchTokens(value) {
    return normalizeSearch(value).split(/\s+/).filter(Boolean);
  }

  function catalogSearchScore(item) {
    const tokens = searchTokens(state.catalogSearch);
    if (!tokens.length) return 0;
    const name = normalizeSearch(item.name);
    const designer = normalizeSearch(item.designer);
    const code = normalizeSearch(item.code);
    const category = normalizeSearch(item.category);
    const haystack = `${designer} ${name} ${code} ${category}`;
    if (!tokens.every(token => haystack.includes(token))) return -1;
    let score = 0;
    for (const token of tokens) {
      if (name === token || designer === token || code === token) score += 12;
      else if (name.startsWith(token) || designer.startsWith(token) || code.startsWith(token)) score += 8;
      else if (name.includes(token)) score += 5;
      else if (designer.includes(token)) score += 4;
      else if (code.includes(token)) score += 3;
      else score += 1;
    }
    return score;
  }

  function catalogMatches(item) {
    if (state.catalogFilter === 'available' && !(item.active !== false && item.availability_status === 'available')) return false;
    if (state.catalogFilter === 'out_of_stock' && !(item.active !== false && item.availability_status === 'out_of_stock')) return false;
    if (state.catalogFilter === 'removed' && item.active !== false) return false;
    if (state.catalogFilter === 'basic' && item.profile_status !== 'basic') return false;
    if (state.catalogFilter === 'basic_missing_source' && !(item.profile_status === 'basic' && !item.source_url)) return false;
    return catalogSearchScore(item) >= 0;
  }

  function renderAdminCatalog() {
    const hasSearch = searchTokens(state.catalogSearch).length > 0;
    const list = state.catalog.filter(catalogMatches).sort((a, b) => {
      if (hasSearch) {
        const diff = catalogSearchScore(b) - catalogSearchScore(a);
        if (diff) return diff;
      }
      return String(a.designer || '').localeCompare(String(b.designer || ''), 'es') || String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
    els.catalogAdminCount.textContent = `${list.length} de ${state.catalog.length} perfumes`;
    if (!list.length) {
      els.catalogAdminList.innerHTML = '<div class="empty-state">No hay perfumes que coincidan con la búsqueda o filtro.</div>';
      return;
    }
    els.catalogAdminList.innerHTML = list.map(item => {
      const image = catalogImageUrl(item);
      const inCatalog = item.active !== false;
      const available = item.availability_status !== 'out_of_stock';
      return `
        <article class="catalog-admin-card ${inCatalog ? '' : 'is-removed'}" data-catalog-id="${esc(item.id)}">
          <div class="catalog-admin-image">${image ? `<img src="${esc(image)}" alt="${esc(item.name)}" loading="lazy" onerror="this.remove();">` : '<span>PRIVÉ</span>'}</div>
          <div class="catalog-admin-main">
            <h3>${esc(item.name || 'Sin nombre')}</h3>
            <p class="catalog-admin-meta">${esc(item.designer || 'Sin diseñador')} · ${esc(item.category || 'Sin categoría')}<br><span class="catalog-admin-code">${esc(item.code || 'Sin clave')}</span></p>
            <div class="catalog-admin-badges">
              ${inCatalog ? `<span class="status-pill ${available ? 'status-stock' : 'status-out'}">${catalogStatusLabel(item.availability_status)}</span>` : '<span class="status-pill status-removed">FUERA DEL CATÁLOGO</span>'}
              <span class="status-pill ${item.profile_status === 'basic' ? 'status-basic' : 'status-enriched'}">${item.profile_status === 'basic' ? 'FICHA BÁSICA' : 'ENRIQUECIDA'}</span>
              ${item.profile_status === 'basic' ? `<span class="status-pill ${item.source_url ? 'status-source-linked' : 'status-source-missing'}">${item.source_url ? 'URL VINCULADA' : 'SIN URL'}</span>` : ''}
            </div>
            <div class="catalog-admin-actions">
              <button class="btn btn-ghost" type="button" data-catalog-action="edit">Editar</button>
              ${inCatalog ? `<button class="btn ${available ? 'btn-warning' : 'btn-primary'}" type="button" data-catalog-action="availability" data-next-status="${available ? 'out_of_stock' : 'available'}">${available ? 'Marcar agotado' : 'Marcar disponible'}</button>` : ''}
              <button class="btn ${inCatalog ? 'btn-danger-soft' : 'btn-ghost'}" type="button" data-catalog-action="catalog-active" data-next-active="${inCatalog ? 'false' : 'true'}">${inCatalog ? 'Eliminar del catálogo' : 'Restaurar al catálogo'}</button>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  async function loadAdminCatalog({ quiet = false } = {}) {
    if (!quiet) setLoading(true, 'Cargando catálogo…');
    try {
      const rows = await rpc('admin_get_catalog_perfumes');
      state.catalog = Array.isArray(rows) ? rows : [];
      renderAdminCatalog();
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  function normalizePerfumeText(value) {
    return String(value || '').toLocaleUpperCase('es-MX');
  }

  function normalizePerfumeCode(value) {
    return normalizePerfumeText(value).trim().replace(/[^A-Z0-9_-]/g, '');
  }

  function normalizeDesignerKey(value, { dropGeneric = false } = {}) {
    const generic = new Set(['PERFUME', 'PERFUMES', 'PARFUM', 'PARFUMS', 'FRAGRANCE', 'FRAGRANCES']);
    const tokens = normalizePerfumeText(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const filtered = dropGeneric ? tokens.filter(token => !generic.has(token)) : tokens;
    return filtered.join(' ');
  }

  function canonicalDesignerFromCatalog(value) {
    const source = normalizePerfumeText(value).trim();
    if (!source) return '';

    const designers = [...new Set(
      state.catalog
        .map(item => normalizePerfumeText(item?.designer).trim())
        .filter(Boolean)
    )];

    const exactKey = normalizeDesignerKey(source);
    const exact = designers.find(designer => normalizeDesignerKey(designer) === exactKey);
    if (exact) return exact;

    const simplified = normalizeDesignerKey(source, { dropGeneric: true });
    if (!simplified) return source;

    const matches = designers.filter(
      designer => normalizeDesignerKey(designer, { dropGeneric: true }) === simplified
    );

    // Solo normalizamos cuando la coincidencia es inequívoca.
    if (matches.length === 1) return matches[0];

    return source;
  }

  function categoryFromCode(codeValue) {
    const code = normalizePerfumeCode(codeValue);
    if (code.startsWith('CP')) return { prefix: 'CP', category: 'Caballero' };
    if (code.startsWith('DP')) return { prefix: 'DP', category: 'Dama' };
    if (code.startsWith('UP')) return { prefix: 'UP', category: 'Unisex' };
    return null;
  }

  function syncCategoryFromCode({ force = false } = {}) {
    const inferred = categoryFromCode(els.perfumeCodeInput.value);
    if (!inferred) {
      state.lastAutoCategoryPrefix = null;
      return;
    }

    const prefixChanged = state.lastAutoCategoryPrefix !== inferred.prefix;

    if (force || prefixChanged || !state.categoryManuallyEdited) {
      els.perfumeCategoryInput.value = inferred.category;
      state.categoryManuallyEdited = false;
      state.lastAutoCategoryPrefix = inferred.prefix;
    }
  }

  function releasePendingPreview() {
    if (state.pendingPerfumePreviewUrl) URL.revokeObjectURL(state.pendingPerfumePreviewUrl);
    state.pendingPerfumePreviewUrl = null;
  }

  function clearPendingPerfumeImage() {
    releasePendingPreview();
    state.pendingPerfumeImage = null;
    state.pendingPerfumeImageSource = null;
  }

  function updateImagePasteState() {
    const code = normalizePerfumeCode(els.perfumeCodeInput.value);
    const enabled = Boolean(code);
    els.perfumeImagePasteZone.classList.toggle('is-disabled', !enabled);
    els.perfumeImagePasteZone.setAttribute('aria-disabled', String(!enabled));
    els.perfumeImageInput.disabled = !enabled;
    els.perfumeImageFilename.textContent = enabled ? `${code}.webp` : '';
    if (!enabled) {
      els.perfumeImagePasteTitle.textContent = 'Primero escribe la clave privada';
      els.perfumeImagePasteHint.textContent = 'Después copia la imagen en el navegador y pégala aquí con Ctrl+V.';
    } else if (state.pendingPerfumeImage) {
      els.perfumeImagePasteTitle.textContent = 'Imagen lista para guardar';
      els.perfumeImagePasteHint.textContent = 'Puedes pegar otra imagen para reemplazarla antes de guardar.';
    } else {
      els.perfumeImagePasteTitle.textContent = 'Pega aquí la imagen del perfume';
      els.perfumeImagePasteHint.textContent = 'Cópiala en el navegador y presiona Ctrl+V. También puedes usar el selector de archivo.';
    }
  }

  function openPerfumeModal(item = null) {
    els.perfumeAdminError.textContent = '';
    els.perfumeAdminForm.reset();
    clearPendingPerfumeImage();
    state.removeExistingPerfumeImage = false;
    state.lastFragranticaImageUrl = null;
    state.categoryManuallyEdited = false;
    state.lastAutoCategoryPrefix = categoryFromCode(item?.code || '')?.prefix || null;
    els.perfumeAdminId.value = item?.id || '';
    els.perfumeAdminModalTitle.textContent = item ? 'Editar perfume' : 'Nuevo perfume';
    els.perfumeSourceUrlInput.value = item?.source_url || '';
    els.perfumeDesignerInput.value = item?.designer || '';
    els.perfumeNameInput.value = item?.name || '';
    els.perfumeCodeInput.value = item?.code || '';
    els.perfumeCategoryInput.value = item?.category || 'Caballero';
    if (!item) syncCategoryFromCode({ force: true });
    els.perfumeImageInput.value = '';
    const image = catalogImageUrl(item);
    els.perfumeImagePreviewWrap.hidden = !image;
    if (image) {
      els.perfumeImagePreview.src = image;
      els.perfumeImagePreviewTitle.textContent = 'Imagen actual';
      const source = item?.image_source === 'fragrantica' ? 'Fragrantica' : item?.image_source === 'manual' ? 'Manual' : 'Histórica';
      els.perfumeImagePreviewHint.textContent = `Origen: ${source} · puedes reemplazarla o eliminarla sin afectar los demás datos.`;
    }
    els.removePerfumeImageBtn.hidden = !image;
    els.perfumeImagePasteZone.classList.remove('has-image');
    updateImagePasteState();
    updateSourceStatus();
    els.perfumeAdminModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => (item ? els.perfumeDesignerInput : els.perfumeSourceUrlInput).focus({ preventScroll: true }), 50);
  }

  function closePerfumeModal() {
    els.perfumeAdminModal.hidden = true;
    els.perfumeAdminError.textContent = '';
    els.perfumeImageInput.value = '';
    clearPendingPerfumeImage();
    state.removeExistingPerfumeImage = false;
    state.lastFragranticaImageUrl = null;
    state.categoryManuallyEdited = false;
    state.lastAutoCategoryPrefix = null;
    els.perfumeImagePasteZone.classList.remove('has-image');
    document.body.style.overflow = '';
  }

  function storageObjectPath(path) {
    return String(path || '').split('/').map(encodeURIComponent).join('/');
  }

  async function decodeImageSource(blob) {
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(blob); } catch (_) { /* Safari puede necesitar el decodificador de img. */ }
    }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function clearConnectedLightBackground(ctx, width, height) {
    // S13 / V6: matte cleanup de precisión.
    // 1) identifica SOLO el fondo claro conectado físicamente al borde;
    // 2) limpia el fringe JPEG/antialias en una banda muy corta;
    // 3) descontamina el blanco residual usando color real del interior.
    // No se aplica chroma-key global, por lo que las piezas blancas reales
    // del frasco quedan protegidas si su interior también es blanco.
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;
    const total = width * height;
    const background = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const stats = index => {
      const o = index * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2], a = data[o + 3];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return { r, g, b, a, min, max, chroma: max - min, light: (r + g + b) / 3 };
    };

    const isStrictBackground = index => {
      const { a, min, chroma, light } = stats(index);
      if (a === 0) return true;
      return min >= 236 && light >= 240 && chroma <= 24;
    };

    let borderSamples = 0;
    let lightBorder = 0;
    const inspect = idx => {
      borderSamples++;
      if (isStrictBackground(idx)) lightBorder++;
    };

    for (let x = 0; x < width; x++) {
      inspect(x);
      if (height > 1) inspect((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      inspect(y * width);
      if (width > 1) inspect(y * width + width - 1);
    }

    // Una fuente con transparencia nativa o fondo artístico no se altera.
    if (!borderSamples || lightBorder / borderSamples < 0.55) return false;

    const enqueue = idx => {
      if (idx < 0 || idx >= total || background[idx] || !isStrictBackground(idx)) return;
      background[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      enqueue(y * width);
      enqueue(y * width + width - 1);
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = Math.floor(idx / width);
      if (x > 0) enqueue(idx - 1);
      if (x + 1 < width) enqueue(idx + 1);
      if (y > 0) enqueue(idx - width);
      if (y + 1 < height) enqueue(idx + width);
    }

    // El fondo confirmado queda transparente.
    for (let idx = 0; idx < total; idx++) {
      if (background[idx]) data[idx * 4 + 3] = 0;
    }

    // Distancia desde el fondo, limitada a 4 px. Es suficiente para halos de
    // JPEG/antialias sin entrar en detalles reales de la botella.
    const distance = new Uint8Array(total);
    const fringeQueue = new Int32Array(total);
    let fHead = 0, fTail = 0;
    for (let idx = 0; idx < total; idx++) {
      if (!background[idx]) continue;
      fringeQueue[fTail++] = idx;
    }

    const visitFringe = (from, idx) => {
      if (idx < 0 || idx >= total || background[idx] || distance[idx]) return;
      const d = (distance[from] || 0) + 1;
      if (d > 4) return;
      distance[idx] = d;
      fringeQueue[fTail++] = idx;
    };

    while (fHead < fTail) {
      const idx = fringeQueue[fHead++];
      const d = distance[idx] || 0;
      if (d >= 4) continue;
      const x = idx % width;
      const y = Math.floor(idx / width);
      if (x > 0) visitFringe(idx, idx - 1);
      if (x + 1 < width) visitFringe(idx, idx + 1);
      if (y > 0) visitFringe(idx, idx - width);
      if (y + 1 < height) visitFringe(idx, idx + width);
    }

    const original = new Uint8ClampedArray(data);

    const nearby = (idx, radius) => {
      const x = idx % width;
      const y = Math.floor(idx / width);
      const out = [];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          out.push(ny * width + nx);
        }
      }
      return out;
    };

    for (let idx = 0; idx < total; idx++) {
      const d = distance[idx];
      if (!d || d > 4) continue;
      const o = idx * 4;
      if (data[o + 3] === 0) continue;

      const { r, g, b, light, chroma } = stats(idx);

      // Primer anillo: los restos prácticamente blancos pegados al fondo son
      // matte, no detalle. El segundo anillo solo se retira si es aún más neutro.
      if (
        (d === 1 && light >= 218 && chroma <= 46) ||
        (d === 2 && light >= 236 && chroma <= 28)
      ) {
        data[o + 3] = 0;
        continue;
      }

      if (light < 125 || chroma > 72) continue;

      // Buscar color real hacia dentro. Si todo lo cercano también es blanco,
      // tratamos esa zona como parte legítima del frasco y no la tocamos.
      const inner = nearby(idx, 4)
        .filter(n => {
          const no = n * 4;
          if (data[no + 3] < 220 || background[n]) return false;
          const nr = original[no], ng = original[no + 1], nb = original[no + 2];
          const nLight = (nr + ng + nb) / 3;
          const nChroma = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
          return nLight < 218 || nChroma > 34;
        })
        .map(n => {
          const no = n * 4;
          return [original[no], original[no + 1], original[no + 2]];
        });

      if (!inner.length) continue;

      let ir = 0, ig = 0, ib = 0;
      for (const [nr, ng, nb] of inner) {
        ir += nr; ig += ng; ib += nb;
      }
      ir /= inner.length; ig /= inner.length; ib /= inner.length;

      const whiteness = Math.max(0, Math.min(1, (light - 125) / 130));
      const neutrality = Math.max(0, 1 - chroma / 75);
      const proximity = (5 - d) / 4;
      const strength = Math.min(0.96, whiteness * neutrality * (0.58 + 0.38 * proximity));
      if (strength <= 0.05) continue;

      // Descontaminación de matte: sustituye el blanco mezclado por una
      // estimación del color de la botella, conservando el antialias.
      data[o] = Math.round(r * (1 - strength) + ir * strength);
      data[o + 1] = Math.round(g * (1 - strength) + ig * strength);
      data[o + 2] = Math.round(b * (1 - strength) + ib * strength);

      // Solo reducimos alfa de forma fuerte en el borde inmediato y neutro.
      // En anillos interiores prima la corrección de color para conservar detalle.
      if (d === 1 && chroma <= 34) {
        data[o + 3] = Math.round(data[o + 3] * Math.max(0.08, 1 - strength * 0.90));
      } else if (d === 2 && chroma <= 26) {
        data[o + 3] = Math.round(data[o + 3] * Math.max(0.42, 1 - strength * 0.42));
      }
    }

    // V6.1: segunda pasada ADAPTATIVA para fuentes difíciles (p. ej. algunos
    // JPG de Fragrantica con matte blanco ya horneado en el antialias).
    // Solo actúa cuando detecta un píxel claro/neutro pegado al fondo Y existe
    // evidencia de color real más oscuro o cromático hacia el interior.
    // Esto evita volver más agresivo el recorte global que ya funciona bien
    // en botellas como Yara/Valentino.
    const residualDistance = new Uint8Array(total);
    const residualQueue = new Int32Array(total);
    let rHead = 0, rTail = 0;
    for (let idx = 0; idx < total; idx++) {
      if (!background[idx]) continue;
      residualQueue[rTail++] = idx;
    }

    const visitResidual = (from, idx) => {
      if (idx < 0 || idx >= total || background[idx] || residualDistance[idx]) return;
      const d = (residualDistance[from] || 0) + 1;
      if (d > 7) return;
      residualDistance[idx] = d;
      residualQueue[rTail++] = idx;
    };

    while (rHead < rTail) {
      const idx = residualQueue[rHead++];
      const d = residualDistance[idx] || 0;
      if (d >= 7) continue;
      const x = idx % width;
      const y = Math.floor(idx / width);
      if (x > 0) visitResidual(idx, idx - 1);
      if (x + 1 < width) visitResidual(idx, idx + 1);
      if (y > 0) visitResidual(idx, idx - width);
      if (y + 1 < height) visitResidual(idx, idx + width);
    }

    const robustInnerColor = idx => {
      const x = idx % width;
      const y = Math.floor(idx / width);
      const colors = [];
      // Radio algo mayor que la primera pasada para atravesar halos gruesos.
      for (let radius = 2; radius <= 9 && colors.length < 10; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const n = ny * width + nx;
            const no = n * 4;
            if (background[n] || data[no + 3] < 210) continue;
            const nr = data[no], ng = data[no + 1], nb = data[no + 2];
            const nMax = Math.max(nr, ng, nb);
            const nMin = Math.min(nr, ng, nb);
            const nLight = (nr + ng + nb) / 3;
            const nChroma = nMax - nMin;
            // Buscamos señal real del objeto, no más matte blanco.
            if (nLight <= 205 || nChroma >= 38) colors.push([nr, ng, nb, nLight]);
          }
        }
      }
      if (!colors.length) return null;
      // Mediana por luminancia: más robusta que un promedio ante reflejos blancos.
      colors.sort((a, b) => a[3] - b[3]);
      const mid = colors[Math.floor(colors.length / 2)];
      return { r: mid[0], g: mid[1], b: mid[2], light: mid[3] };
    };

    let residualCandidates = 0;
    let residualScore = 0;
    for (let idx = 0; idx < total; idx++) {
      const d = residualDistance[idx];
      if (!d || d > 7) continue;
      const o = idx * 4;
      if (data[o + 3] < 18) continue;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const light = (r + g + b) / 3, chroma = max - min;
      if (light < 168 || chroma > 58) continue;
      const innerColor = robustInnerColor(idx);
      if (!innerColor) continue;
      const contrast = light - innerColor.light;
      if (contrast < 28) continue;
      residualCandidates++;
      residualScore += Math.min(1, contrast / 95) * Math.min(1, (235 - Math.min(235, chroma * 2)) / 180);
    }

    // No activamos la segunda pasada por unos pocos reflejos aislados.
    const adaptiveHalo = residualCandidates >= Math.max(6, Math.round(Math.min(width, height) * 0.008)) && residualScore >= 3.5;

    if (adaptiveHalo) {
      for (let idx = 0; idx < total; idx++) {
        const d = residualDistance[idx];
        if (!d || d > 7) continue;
        const o = idx * 4;
        const alpha = data[o + 3];
        if (alpha < 18) continue;

        const r = data[o], g = data[o + 1], b = data[o + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const light = (r + g + b) / 3, chroma = max - min;
        if (light < 155 || chroma > 68) continue;

        const innerColor = robustInnerColor(idx);
        if (!innerColor) continue;
        const contrast = light - innerColor.light;
        if (contrast < 22) continue;

        const neutrality = Math.max(0, 1 - chroma / 72);
        const brightness = Math.max(0, Math.min(1, (light - 150) / 100));
        const contrastFactor = Math.max(0, Math.min(1, (contrast - 18) / 90));
        const proximity = Math.max(0, (8 - d) / 7);
        const strength = Math.min(0.985, neutrality * brightness * contrastFactor * (0.62 + 0.38 * proximity));
        if (strength < 0.08) continue;

        // Reconstrucción aproximada del foreground tras un matte blanco:
        // mezclamos hacia el color interior y reducimos alfa solo donde la
        // contaminación es más probable. El color se corrige más que el alfa
        // para conservar bordes finos y transparencias naturales.
        const colorStrength = Math.min(0.97, strength * 1.18);
        data[o] = Math.round(r * (1 - colorStrength) + innerColor.r * colorStrength);
        data[o + 1] = Math.round(g * (1 - colorStrength) + innerColor.g * colorStrength);
        data[o + 2] = Math.round(b * (1 - colorStrength) + innerColor.b * colorStrength);

        if (d <= 2 && neutrality > 0.60) {
          data[o + 3] = Math.round(alpha * Math.max(0.06, 1 - strength * 0.82));
        } else if (d <= 4 && neutrality > 0.72) {
          data[o + 3] = Math.round(alpha * Math.max(0.48, 1 - strength * 0.34));
        }
      }
    }

    ctx.putImageData(image, 0, 0);
    return true;
  }

  async function requireWebpBlob(blob) {
    // Canvas puede entregar PNG si el navegador no admite codificar WebP.
    // No se permite guardarlo con extensión o MIME WebP falsos.
    if (!blob || blob.type.toLowerCase() !== 'image/webp' || blob.size < 12) {
      throw new Error('Tu navegador no generó una imagen WebP válida. Intenta desde un navegador actualizado.');
    }
    const signature = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const riff = String.fromCharCode(...signature.slice(0, 4));
    const webp = String.fromCharCode(...signature.slice(8, 12));
    if (riff !== 'RIFF' || webp !== 'WEBP') throw new Error('La imagen no tiene un formato WebP válido.');
    return blob;
  }

  async function encodeWebpFallback(ctx, width, height) {
    // Safari may decode WebP without providing native canvas WebP encoding.
    // The self-hosted codec receives only the cleaned canvas pixels, not a remote upload.
    const readPixels = () => new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer);
    if (typeof Worker === 'function') {
      try {
        const bytes = await new Promise((resolve, reject) => {
          let worker, timer;
          const finish = (error, result) => {
            clearTimeout(timer);
            worker?.terminate();
            if (error) reject(error); else resolve(result);
          };
          try {
            worker = new Worker(WEBP_WORKER_URL, { type: 'module' });
            worker.onmessage = ({ data }) => data?.bytes
              ? finish(null, data.bytes) : finish(new Error(data?.error || 'No se pudo codificar WebP.'));
            worker.onerror = event => { event.preventDefault(); finish(new Error(event.message || 'No se pudo iniciar el codificador WebP.')); };
            worker.onmessageerror = () => finish(new Error('El codificador WebP no devolvió datos válidos.'));
            timer = setTimeout(() => finish(new Error('Tiempo de conversión WebP agotado.')), 30000);
            const pixels = readPixels();
            worker.postMessage({ pixels: pixels.buffer, width, height }, [pixels.buffer]);
          } catch (error) { finish(error); }
        });
        return await requireWebpBlob(new Blob([bytes], { type: 'image/webp' }));
      } catch (error) {
        // If the device cannot create a module worker, try the same codec directly.
        console.warn('PRIVÉ: codificador WebP en worker no disponible; usando modo directo.', error);
      }
    }
    const { encodeRgba } = await import('./vendor/webp/encoder.mjs?v=27.1');
    const bytes = await encodeRgba(readPixels(), width, height);
    return requireWebpBlob(new Blob([bytes], { type: 'image/webp' }));
  }

  async function encodeCanvasWebp(canvas, ctx, width, height, fallback = encodeWebpFallback) {
    try {
      const native = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('El codificador nativo no respondió.')), 15000);
        try {
          canvas.toBlob(result => { clearTimeout(timer); resolve(result); }, 'image/webp', 0.97);
        } catch (error) { clearTimeout(timer); reject(error); }
      });
      return await requireWebpBlob(native);
    } catch (_) {
      try {
        return await requireWebpBlob(await fallback(ctx, width, height));
      } catch (error) {
        console.error('PRIVÉ: no se pudo convertir la imagen mediante el codificador alternativo.', error);
        throw new Error('No se pudo preparar la imagen en WebP. Comprueba tu conexión e inténtalo otra vez. No se guardó una imagen incorrecta.');
      }
    }
  }

  async function convertImageToWebp(blob) {
    if (!blob || !String(blob.type || '').startsWith('image/')) throw new Error('El portapapeles no contiene una imagen válida.');
    if (blob.size > 16 * 1024 * 1024) throw new Error('La imagen original es demasiado grande. Usa una imagen menor a 16 MB.');
    const source = await decodeImageSource(blob);
    const sourceWidth = source.width || source.naturalWidth;
    const sourceHeight = source.height || source.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error('No se pudo leer el tamaño de la imagen.');

    // S13 / V6: conservar mucho más detalle del archivo original. Antes el
    // navegador limitaba a 1400 px y WEBP 0.90; ahora preservamos hasta 2400 px
    // y exportamos a calidad alta. No hacemos "upscale" artificial: si la fuente
    // ya es pequeña, la prioridad es conseguir una fuente HD desde la Edge Function.
    const maxSide = 2400;
    const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
    if (!ctx) throw new Error('Tu navegador no pudo preparar la imagen.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    if (typeof source.close === 'function') source.close();

    // Conserva transparencia nativa y, cuando la fuente viene sobre blanco,
    // elimina únicamente el fondo conectado al borde y descontamina el fringe.
    clearConnectedLightBackground(ctx, width, height);

    return encodeCanvasWebp(canvas, ctx, width, height);
  }

  async function setPendingPerfumeImage(blob, sourceLabel = 'pegada', sourceType = 'manual') {
    const code = normalizePerfumeCode(els.perfumeCodeInput.value);
    const webp = await convertImageToWebp(blob);
    releasePendingPreview();
    state.pendingPerfumeImage = webp;
    state.pendingPerfumeImageSource = sourceType;
    state.removeExistingPerfumeImage = false;
    state.pendingPerfumePreviewUrl = URL.createObjectURL(webp);
    els.perfumeImagePreview.src = state.pendingPerfumePreviewUrl;
    els.perfumeImagePreviewWrap.hidden = false;
    els.removePerfumeImageBtn.hidden = false;
    els.perfumeImagePreviewTitle.textContent = code ? 'Imagen lista' : 'Vista previa de la botella';
    const originText = sourceType === 'fragrantica' ? 'Traída de Fragrantica' : (sourceLabel === 'pegada' ? 'Pegada manualmente' : 'Seleccionada manualmente');
    els.perfumeImagePreviewHint.textContent = code
      ? `${originText} y convertida a WEBP · se guardará como ${code}.webp`
      : `${originText} y convertida a WEBP · escribe la clave privada para definir el nombre del archivo`;
    els.perfumeImagePasteZone.classList.add('has-image');
    updateImagePasteState();
  }

  async function uploadPerfumeImage(blob, codeValue, { upsert = false } = {}) {
    if (!blob) return null;
    await requireWebpBlob(blob);
    const code = normalizePerfumeCode(codeValue);
    if (!code) throw new Error('Falta la clave privada para nombrar la imagen.');
    if (!(await ensureSession())) throw new Error('Tu sesión expiró.');
    const path = `catalog/${code}.webp`;
    const res = await fetch(`${state.config.url}/storage/v1/object/perfume-images/${storageObjectPath(path)}`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=31536000', 'x-upsert': upsert ? 'true' : 'false' },
      body: blob
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const message = data?.message || data?.error || 'No se pudo subir la imagen.';
      if (/row level security|rls/i.test(message)) {
        throw new Error('Supabase bloqueó la actualización de la imagen por permisos de Storage. Ejecuta el parche S11 V4 de RLS y vuelve a intentar.');
      }
      throw new Error(message);
    }
    return {
      path,
      url: `${state.config.url}/storage/v1/object/public/perfume-images/${storageObjectPath(path)}?v=${Date.now()}`
    };
  }

  async function deletePerfumeImage(path) {
    if (!path) return;
    try {
      await fetch(`${state.config.url}/storage/v1/object/perfume-images/${storageObjectPath(path)}`, {
        method: 'DELETE', headers: authHeaders()
      });
    } catch {}
  }


  function normalizeFragranticaUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error('La URL de Fragrantica no tiene un formato válido.'); }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (parsed.protocol !== 'https:' || !['fragrantica.com', 'fragrantica.es'].includes(hostname) || !/\/perfume\//i.test(parsed.pathname)) {
      throw new Error('Pega una URL de la ficha de un perfume en Fragrantica.');
    }
    return parsed.href;
  }

  async function fetchFragranticaPreview({ applyText = true, loadImage = true } = {}) {
    const url = normalizeFragranticaUrl(sourceUrlValue());
    if (!url) throw new Error('Pega primero la URL de Fragrantica.');
    els.perfumeSourceUrlInput.value = url;
    updateSourceStatus('loading');
    const data = await edgeFunction('fragrantica-autofill', { url });
    const canonical = String(data?.source_url || url).trim();
    els.perfumeSourceUrlInput.value = canonical;
    if (applyText) {
      if (data?.designer) {
        els.perfumeDesignerInput.value = canonicalDesignerFromCatalog(data.designer);
      }
      if (data?.name) {
        els.perfumeNameInput.value = normalizePerfumeText(data.name).trim();
      }
    }
    state.lastFragranticaImageUrl = String(data?.image_url || '').trim() || null;
    updateSourceStatus();

    if (loadImage && state.lastFragranticaImageUrl) {
      try {
        const blob = await edgeFunction('fragrantica-autofill', { action: 'image', url }, { expect: 'blob' });
        await setPendingPerfumeImage(blob, 'fragrantica', 'fragrantica');
        els.perfumeAdminError.textContent = '';
      } catch (imageError) {
        els.perfumeAdminError.textContent = `Datos encontrados, pero no se pudo traer la botella principal automáticamente: ${friendlyNetworkError(imageError).message}. Puedes pegarla o elegirla manualmente.`;
      }
    }
    return data;
  }

  async function removePerfumeImageFromForm() {
    clearPendingPerfumeImage();
    const id = els.perfumeAdminId.value || null;
    const current = id ? state.catalog.find(item => item.id === id) : null;
    state.removeExistingPerfumeImage = Boolean(current && catalogImageUrl(current));
    els.perfumeImagePreviewWrap.hidden = true;
    els.removePerfumeImageBtn.hidden = true;
    els.perfumeImagePasteZone.classList.remove('has-image');
    updateImagePasteState();
    toast('Imagen retirada del formulario. Los demás datos no cambian.');
  }

  async function savePerfume(event) {
    event.preventDefault();
    els.perfumeAdminError.textContent = '';
    els.savePerfumeAdminBtn.disabled = true;
    const id = els.perfumeAdminId.value || null;
    const current = id ? state.catalog.find(item => item.id === id) : null;
    let uploaded = null;
    let newId = null;
    try {
      setLoading(true, id ? 'Guardando cambios…' : 'Creando perfume…');
      const code = normalizePerfumeCode(els.perfumeCodeInput.value);
      if (!code) throw new Error('La clave privada es obligatoria.');
      const sourceUrl = sourceUrlValue() ? normalizeFragranticaUrl(sourceUrlValue()) : null;
      const previousCode = normalizePerfumeCode(current?.code || '');
      const codeChanged = Boolean(id && previousCode && previousCode !== code);

      // Si se cambia la clave y se conserva imagen, necesitamos una nueva copia
      // para respetar la regla CLAVE.webp. Eliminar la imagen sí permite cambiar clave.
      if (codeChanged && catalogImageUrl(current) && !state.pendingPerfumeImage && !state.removeExistingPerfumeImage) {
        throw new Error(`Cambiaste la clave de ${previousCode} a ${code}. Pega/restaura la imagen o elimínala antes de guardar para mantener ${code}.webp.`);
      }

      if (id) {
        await rpc('admin_update_perfume_v2', {
          p_perfume_id: id,
          p_name: normalizePerfumeText(els.perfumeNameInput.value).trim(),
          p_designer: normalizePerfumeText(els.perfumeDesignerInput.value).trim(),
          p_category: els.perfumeCategoryInput.value,
          p_code: code,
          p_source_url: sourceUrl
        });

        if (state.pendingPerfumeImage) {
          uploaded = await uploadPerfumeImage(state.pendingPerfumeImage, code, { upsert: !codeChanged });
          await rpc('admin_set_perfume_image_v2', {
            p_perfume_id: id,
            p_image_url: uploaded.url,
            p_image_storage_path: uploaded.path,
            p_image_source: state.pendingPerfumeImageSource || 'manual'
          });
          if (current?.image_storage_path && current.image_storage_path !== uploaded.path) {
            await deletePerfumeImage(current.image_storage_path);
          }
        } else if (state.removeExistingPerfumeImage) {
          await rpc('admin_clear_perfume_image', { p_perfume_id: id });
          if (current?.image_storage_path) await deletePerfumeImage(current.image_storage_path);
        }
        toast('Perfume actualizado correctamente.');
      } else {
        // El archivo se sube primero porque el RPC guarda la URL final en la misma
        // transacción que perfume + clave + URL fuente. Si el RPC falla, limpiamos
        // únicamente el archivo recién creado.
        if (state.pendingPerfumeImage) {
          uploaded = await uploadPerfumeImage(state.pendingPerfumeImage, code, { upsert: false });
        }
        newId = await rpc('admin_create_perfume_v2', {
          p_name: normalizePerfumeText(els.perfumeNameInput.value).trim(),
          p_designer: normalizePerfumeText(els.perfumeDesignerInput.value).trim(),
          p_category: els.perfumeCategoryInput.value,
          p_code: code,
          p_source_url: sourceUrl,
          p_image_url: uploaded?.url || null,
          p_image_storage_path: uploaded?.path || null,
          p_image_source: uploaded ? (state.pendingPerfumeImageSource || 'manual') : null
        });
        if (!newId) throw new Error('Supabase no devolvió el ID del perfume creado.');
        toast('Perfume creado · URL fuente guardada para enriquecimiento futuro.');
      }
      closePerfumeModal();
      await loadAdminCatalog({ quiet: true });
    } catch (error) {
      if (!id && uploaded && !newId) await deletePerfumeImage(uploaded.path);
      els.perfumeAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.perfumeAdminError.textContent, true);
    } finally {
      setLoading(false);
      els.savePerfumeAdminBtn.disabled = false;
    }
  }

  async function changePerfumeAvailability(item, nextStatus) {
    const label = nextStatus === 'out_of_stock' ? 'agotado temporalmente' : 'disponible';
    if (!window.confirm(`¿Marcar ${item.name} como ${label}?`)) return;
    setLoading(true, 'Actualizando disponibilidad…');
    try {
      await rpc('admin_set_perfume_availability', { p_perfume_id: item.id, p_status: nextStatus });
      item.availability_status = nextStatus;
      renderAdminCatalog();
      toast(nextStatus === 'out_of_stock' ? 'Perfume marcado como agotado.' : 'Perfume disponible nuevamente.');
    } catch (error) {
      toast(friendlyNetworkError(error).message, true);
    } finally { setLoading(false); }
  }


  async function changePerfumeCatalogActive(item, nextActive) {
    const restoring = Boolean(nextActive);
    const message = restoring
      ? `¿Restaurar ${item.name} al catálogo? Volverá a aparecer para clientes y distribuidores.`
      : `¿Eliminar ${item.name} del catálogo?\n\nDejará de aparecer para clientes y distribuidores, pero conservaremos su historial de pedidos para no romper reportes anteriores.`;
    if (!window.confirm(message)) return;
    setLoading(true, restoring ? 'Restaurando perfume…' : 'Eliminando del catálogo…');
    try {
      await rpc('admin_set_perfume_catalog_active', { p_perfume_id: item.id, p_active: restoring });
      item.active = restoring;
      renderAdminCatalog();
      toast(restoring ? 'Perfume restaurado al catálogo.' : 'Perfume eliminado del catálogo. Su historial se conserva.');
    } catch (error) {
      toast(friendlyNetworkError(error).message, true);
    } finally { setLoading(false); }
  }


  function roleLabel(role) {
    if (role === 'admin') return 'ADMIN';
    if (role === 'distributor') return 'DISTRIBUIDOR';
    return 'CUENTA';
  }

  function userStatusLabel(status) { return status === 'active' ? 'ACTIVO' : 'INACTIVO'; }

  function userMatches(item) {
    const query = normalizeSearch(state.usersSearch);
    if (state.usersFilter === 'inactive' && item.status === 'active') return false;
    if (['admin','distributor'].includes(state.usersFilter) && item.role !== state.usersFilter) return false;
    if (!query) return true;
    const haystack = normalizeSearch(`${item.full_name || ''} ${item.alias || ''} ${item.email || ''} ${item.phone || ''} ${item.city || ''}`);
    return searchTokens(query).every(token => haystack.includes(token));
  }

  function renderUsers() {
    const rows = state.users.filter(userMatches);
    els.usersCount.textContent = `${rows.length} ${rows.length === 1 ? 'cuenta' : 'cuentas'}`;
    if (!rows.length) {
      els.usersList.innerHTML = '<div class="empty-state">No hay cuentas que coincidan con este filtro.</div>';
      return;
    }
    els.usersList.innerHTML = rows.map(item => `
      <article class="user-admin-card" data-user-id="${esc(item.id)}">
        <div class="user-admin-head">
          <div><h3>${esc(item.alias || item.full_name || 'Usuario')}</h3><p class="user-admin-email">${esc(item.email || 'Sin correo Auth')}</p></div>
          <div class="catalog-admin-badges"><span class="status-pill status-role-${esc(item.role)}">${roleLabel(item.role)}</span><span class="status-pill ${item.status === 'active' ? 'status-user-active' : 'status-user-inactive'}">${userStatusLabel(item.status)}</span></div>
        </div>
        <div class="user-admin-meta">
          <div><span>Nombre</span><strong>${esc(item.full_name || '—')}</strong></div>
          <div><span>Teléfono</span><strong>${esc(item.phone || '—')}</strong></div>
          <div><span>Ciudad</span><strong>${esc(item.city || '—')}</strong></div>
          <div><span>Último acceso</span><strong>${esc(formatDateTime(item.last_sign_in_at))}</strong></div>
          <div><span>Alta</span><strong>${esc(formatDate(item.created_at || item.auth_created_at))}</strong></div>
        </div>
        <div class="user-admin-actions">
          <button class="btn btn-primary" type="button" data-user-action="edit">Editar</button>
          <button class="btn btn-ghost" type="button" data-user-action="password">Contraseña</button>
        </div>
      </article>`).join('');
  }

  async function loadUsers({ quiet = false } = {}) {
    if (!quiet) setLoading(true, 'Cargando usuarios…');
    try {
      const response = await edgeFunction('admin-users', { action: 'list' });
      state.users = Array.isArray(response?.data) ? response.data : [];
      renderUsers();
    } finally { if (!quiet) setLoading(false); }
  }


  function closeUserModal() { els.userAdminModal.hidden = true; els.userAdminForm.reset(); els.userAdminError.textContent = ''; }

  function openUserModal(item = null) {
    els.userAdminForm.reset();
    els.userAdminError.textContent = '';
    const editing = Boolean(item);
    els.userAdminId.value = item?.id || '';
    els.userAdminModalTitle.textContent = editing ? 'Editar cuenta' : 'Nuevo distribuidor';
    els.saveUserAdminBtn.textContent = editing ? 'Guardar cambios' : 'Crear distribuidor';
    els.createPasswordField.hidden = editing;
    els.userPasswordInput.required = !editing;
    els.userFullNameInput.value = item?.full_name || '';
    els.userAliasInput.value = item?.alias || '';
    els.userEmailInput.value = item?.email || '';
    els.userPhoneInput.value = item?.phone || '';
    els.userRoleInput.value = item?.role === 'admin' ? 'admin' : 'distributor';
    els.userStatusInput.value = item?.status || 'active';
    els.userCityInput.value = item?.city || '';
    els.userAdminModal.hidden = false;
    setTimeout(() => els.userFullNameInput.focus(), 50);
  }

  function userFormPayload() {
    return {
      id: els.userAdminId.value || undefined,
      full_name: els.userFullNameInput.value,
      alias: els.userAliasInput.value,
      email: els.userEmailInput.value,
      phone: els.userPhoneInput.value,
      role: els.userRoleInput.value,
      status: els.userStatusInput.value,
      city: els.userCityInput.value,
      password: els.userAdminId.value ? undefined : els.userPasswordInput.value
    };
  }

  async function saveUser(event) {
    event.preventDefault();
    els.userAdminError.textContent = '';
    const editing = Boolean(els.userAdminId.value);
    const payload = userFormPayload();
    if (payload.role === 'admin' && !window.confirm('Estás asignando acceso de ADMINISTRADOR. ¿Confirmas este rol?')) return;
    setLoading(true, editing ? 'Guardando cuenta…' : 'Creando distribuidor…');
    try {
      await edgeFunction('admin-users', { action: editing ? 'update' : 'create', ...payload });
      closeUserModal();
      await loadUsers({ quiet: true });
      toast(editing ? 'Cuenta actualizada.' : 'Distribuidor creado correctamente.');
    } catch (error) {
      els.userAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.userAdminError.textContent, true);
    } finally { setLoading(false); }
  }

  function closePasswordModal() { els.passwordAdminModal.hidden = true; els.passwordAdminForm.reset(); els.passwordAdminError.textContent = ''; }

  function openPasswordModal(item) {
    els.passwordAdminForm.reset();
    els.passwordAdminError.textContent = '';
    els.passwordUserId.value = item.id;
    els.passwordUserLabel.textContent = `${item.alias || item.full_name || 'Usuario'} · ${item.email || ''}`;
    els.passwordAdminModal.hidden = false;
    setTimeout(() => els.passwordNewInput.focus(), 50);
  }

  async function savePassword(event) {
    event.preventDefault();
    els.passwordAdminError.textContent = '';
    if (els.passwordNewInput.value !== els.passwordConfirmInput.value) {
      els.passwordAdminError.textContent = 'Las contraseñas no coinciden.';
      return;
    }
    if (els.passwordNewInput.value.length < 8) {
      els.passwordAdminError.textContent = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }
    if (!window.confirm('¿Actualizar la contraseña de esta cuenta?')) return;
    setLoading(true, 'Actualizando contraseña…');
    try {
      await edgeFunction('admin-users', { action: 'reset_password', id: els.passwordUserId.value, password: els.passwordNewInput.value });
      closePasswordModal();
      toast('Contraseña actualizada correctamente.');
    } catch (error) {
      els.passwordAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.passwordAdminError.textContent, true);
    } finally { setLoading(false); }
  }

  function deliveryIsAdminRow(row) {
    return ['direct_client', 'admin_sample', 'admin_samples', 'admin_stock', 'admin_note_review'].includes(String(row.delivery_kind || ''));
  }

  function deliveryPersonKey(row) {
    return String(row.distributor_id || row.order_id || '');
  }

  function deliveryPersonLabel(row) {
    if (deliveryIsAdminRow(row)) return 'Mi pedido';
    return row.distributor_alias || row.distributor_name || 'Distribuidor';
  }

  function deliveryVisibleName(row) {
    if (row.delivery_kind === 'direct_client') return row.delivery_recipient || row.customer_note || 'Cliente';
    if (row.delivery_kind === 'admin_note_review') return 'REVISAR NOTA';
    if (row.delivery_kind === 'admin_stock') return 'Stock';
    return deliveryPersonLabel(row);
  }

  function deliveryIsSample(row) {
    return Number(row.sample_quantity || 0) > 0 && Number(row.quantity || 0) === 0;
  }

  function deliveryUnits(rows, type = state.deliveryType) {
    return rows.reduce((sum, row) => sum + Number((type === 'samples' ? row.sample_quantity : row.quantity) || 0), 0);
  }

  function deliveryUnitLabel(units, type = state.deliveryType) {
    return type === 'samples' ? `muestra${units === 1 ? '' : 's'}` : `perfume${units === 1 ? '' : 's'}`;
  }

  function deliveryUnitText(units, type = state.deliveryType) {
    return `${units} ${deliveryUnitLabel(units, type)}`;
  }

  function deliveryMatches(row) {
    if (!state.selectedDeliveryRecipient) return false;
    if (deliveryPersonKey(row) !== state.selectedDeliveryRecipient) return false;
    if (state.deliveryType === 'samples' && !deliveryIsSample(row)) return false;
    if (state.deliveryType === 'perfumes' && deliveryIsSample(row)) return false;
    if (state.deliveryFilter === 'pending' && row.delivered) return false;
    if (state.deliveryFilter === 'delivered' && !row.delivered) return false;
    const q = state.deliverySearch.trim().toLowerCase();
    if (!q) return true;
    return `${row.perfume_name || ''} ${row.perfume_code || ''} ${deliveryVisibleName(row)} ${row.customer_note || ''} ${row.folio || ''}`.toLowerCase().includes(q);
  }

  function selectedDeliveryRows() {
    if (!state.deliverySelection.size) return [];
    return state.deliveryItems.filter(row => !row.delivered && state.deliverySelection.has(String(row.delivery_key || '')));
  }

  function selectableDeliveryRows() {
    if (!state.selectedDeliveryRecipient) return [];
    return state.deliveryItems.filter(row => !row.delivered && deliveryMatches(row) && String(row.delivery_key || ''));
  }

  function selectAllDeliveries() {
    if (state.deliveryBatchBusy) return;
    const rows = selectableDeliveryRows();
    for (const row of rows) state.deliverySelection.add(String(row.delivery_key));
    renderDeliveries();
  }

  function clearDeliverySelection(render = true) {
    state.deliverySelection.clear();
    if (render) renderDeliveries();
  }

  function renderDeliverySelectionBar() {
    if (!els.deliverySelectionBar) return;
    const rows = selectedDeliveryRows();
    const selectableRows = selectableDeliveryRows();
    if (!selectableRows.length || !state.selectedDeliveryRecipient) {
      els.deliverySelectionBar.hidden = true;
      els.deliverySelectionCount.textContent = '0 seleccionados';
      els.selectAllDeliveryBtn.disabled = true;
      els.clearDeliverySelectionBtn.disabled = true;
      els.markSelectedDeliveredBtn.disabled = true;
      return;
    }

    const units = deliveryUnits(rows);
    const selectableUnits = deliveryUnits(selectableRows);
    const allSelected = selectableRows.every(row => state.deliverySelection.has(String(row.delivery_key || '')));
    const allLabel = state.deliveryType === 'samples' ? 'Seleccionar todas' : 'Seleccionar todos';
    const selectedAllLabel = state.deliveryType === 'samples' ? 'Todas seleccionadas' : 'Todos seleccionados';

    els.deliverySelectionBar.hidden = false;
    els.deliverySelectionCount.textContent = deliveryUnitText(units);
    els.selectAllDeliveryBtn.disabled = state.deliveryBatchBusy || allSelected;
    els.selectAllDeliveryBtn.textContent = allSelected ? `${selectedAllLabel} (${selectableUnits})` : `${allLabel} (${selectableUnits})`;
    els.clearDeliverySelectionBtn.disabled = state.deliveryBatchBusy || !rows.length;
    els.markSelectedDeliveredBtn.disabled = state.deliveryBatchBusy || !rows.length;
    els.markSelectedDeliveredBtn.textContent = `Entregar ${deliveryUnitText(units)}`;
  }

  function deliveryPersonGroups() {
    const groups = new Map();
    for (const row of state.deliveryItems) {
      const key = deliveryPersonKey(row);
      if (!key) continue;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          label: deliveryPersonLabel(row),
          isAdmin: deliveryIsAdminRow(row),
          distributorName: row.distributor_name || '',
          folios: new Set(),
          rows: []
        });
      }
      const group = groups.get(key);
      group.rows.push(row);
      if (row.folio) group.folios.add(row.folio);
      if (deliveryIsAdminRow(row)) {
        group.isAdmin = true;
        group.label = 'Mi pedido';
      }
    }
    return [...groups.values()].sort((a, b) => {
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
    });
  }

  function deliveryVisualStatus(pending, done) {
    return pending > 0 ? (done > 0 ? 'partial' : 'pending') : 'complete';
  }

  function deliveryStatusText(status) {
    return status === 'complete' ? 'Entregado' : status === 'partial' ? 'Parcial' : 'Pendiente';
  }

  function deliveryMetricBlock(kind, perfumes, samples) {
    const isDone = kind === 'done';
    return `<span class="delivery-metric-block delivery-metric-${kind} ${perfumes + samples === 0 ? 'is-zero' : ''}">
      <span class="delivery-metric-label">${isDone ? 'Entregados' : 'Pendientes'}</span>
      <span class="delivery-metric-unit"><b>${perfumes}</b><span>${deliveryUnitLabel(perfumes, 'perfumes')}</span></span>
      <span class="delivery-metric-unit"><b>${samples}</b><span>${deliveryUnitLabel(samples, 'samples')}</span></span>
    </span>`;
  }

  function renderDeliveryCyclePicker() {
    const cycles = state.deliveryCycles.filter(c => !c.archived_at).sort(recentCycleFirst);
    if (!cycles.length) {
      els.deliveryCyclePicker.innerHTML = '<div class="empty-state">No hay cortes confirmados disponibles para entregas.</div>';
      els.deliveryWorkspace.hidden = true;
      return;
    }

    const active = cycles.filter(c => c.activated_at);
    const inactive = cycles.filter(c => !c.activated_at);

    els.deliveryCyclePicker.innerHTML = `
      ${inactive.length ? `<div class="delivery-cycle-group"><h3>Cortes listos para iniciar</h3>${inactive.map(c => `
        <article class="delivery-cycle-card" data-delivery-cycle="${esc(c.cycle_id)}">
          <div>
            <strong>${esc(c.cycle_name || 'Corte')}</strong>
            <small>${Number(c.confirmed_orders)||0} pedidos · ${Number(c.total_perfumes)||0} perfumes · ${Number(c.total_samples)||0} muestras</small>
          </div>
          <button class="btn btn-ghost" type="button" data-delivery-action="activate">Iniciar entregas</button>
        </article>`).join('')}</div>` : ''}
      ${active.length ? `<div class="delivery-cycle-group"><h3>En seguimiento</h3>${active.map(c => {
        const pending = (Number(c.pending_perfumes)||0) + (Number(c.pending_samples)||0);
        const done = (Number(c.delivered_perfumes)||0) + (Number(c.delivered_samples)||0);
        const status = deliveryVisualStatus(pending, done);
        return `<article class="delivery-cycle-card delivery-status-${status} ${state.selectedDeliveryCycle?.cycle_id === c.cycle_id ? 'is-selected' : ''}" data-delivery-cycle="${esc(c.cycle_id)}">
          <div>
            <strong>${esc(c.cycle_name || 'Corte')}</strong>
            <span class="delivery-status-badge">${deliveryStatusText(status)}</span>
            <small>${deliveryUnitText(Number(c.pending_perfumes)||0, 'perfumes')} · ${deliveryUnitText(Number(c.pending_samples)||0, 'samples')} pendientes</small>
          </div>
          <button class="btn btn-primary" type="button" data-delivery-action="open">Abrir</button>
        </article>`;
      }).join('')}</div>` : ''}`;
  }

  function renderDeliveryRecipients() {
    const groups = deliveryPersonGroups();
    if (!groups.length) {
      els.deliveryRecipientPicker.innerHTML = '<div class="empty-state">Este corte no tiene perfumes ni muestras para entregar.</div>';
      els.deliveryRecipientWorkspace.hidden = true;
      return;
    }

    els.deliveryRecipientPicker.innerHTML = groups.map(group => {
      const pending = group.rows.filter(r => !r.delivered);
      const perfumePending = pending.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
      const samplePending = pending.reduce((sum, r) => sum + Number(r.sample_quantity || 0), 0);
      const done = group.rows.filter(r => r.delivered);
      const perfumeDone = deliveryUnits(done, 'perfumes');
      const sampleDone = deliveryUnits(done, 'samples');
      const meta = group.isAdmin
        ? 'Clientes directos, stock y muestras'
        : (group.distributorName && group.distributorName !== group.label ? group.distributorName : 'Distribuidor PRIVÉ');
      const status = deliveryVisualStatus(perfumePending + samplePending, perfumeDone + sampleDone);
      return `<button class="delivery-recipient-card delivery-status-${status} ${state.selectedDeliveryRecipient === group.key ? 'is-selected' : ''}" type="button" data-delivery-recipient="${esc(group.key)}" aria-pressed="${state.selectedDeliveryRecipient === group.key ? 'true' : 'false'}">
        <span class="delivery-recipient-head">
          <span class="delivery-recipient-icon">${group.isAdmin ? 'PRIVÉ' : esc(group.label.slice(0,2).toUpperCase())}</span>
          <span class="delivery-recipient-copy">
            <strong>${esc(group.label)}</strong>
            <small>${esc(meta)}</small>
          </span>
          <span class="delivery-status-badge">${deliveryStatusText(status)}</span>
        </span>
        <span class="delivery-recipient-metrics">
          ${deliveryMetricBlock('pending', perfumePending, samplePending)}
          ${deliveryMetricBlock('done', perfumeDone, sampleDone)}
        </span>
      </button>`;
    }).join('');
  }

  function selectedDeliveryGroup() {
    return deliveryPersonGroups().find(group => group.key === state.selectedDeliveryRecipient) || null;
  }

  function renderDeliveryRecipientHeader() {
    const group = selectedDeliveryGroup();
    if (!group) {
      els.deliveryRecipientWorkspace.hidden = true;
      return;
    }
    els.deliveryRecipientWorkspace.hidden = false;
    els.deliveryRecipientTitle.textContent = group.label;
    const folios = [...group.folios];
    els.deliveryRecipientMeta.textContent = `${group.isAdmin ? 'Pedido directo del administrador' : 'Pedido consolidado del distribuidor'}${folios.length ? ` · ${folios.join(', ')}` : ''}`;

    const filtered = group.rows.filter(row => state.deliveryFilter === 'all' || (state.deliveryFilter === 'pending' ? !row.delivered : row.delivered));
    const perfumes = deliveryUnits(filtered, 'perfumes');
    const samples = deliveryUnits(filtered, 'samples');
    els.deliveryPerfumeTabCount.textContent = perfumes;
    els.deliverySampleTabCount.textContent = samples;
    els.deliveryTypeFilters.querySelectorAll('[data-delivery-type]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.deliveryType === state.deliveryType);
    });
  }

  // S35: identifica las unidades cuya entrega mueve inventario de una Fayuca.
  function s35DeliveryLine(row) {
    return Number(row.quantity || 0) > 0 ? state.s35Delivery?.get(row.order_item_id) || null : null;
  }

  function renderDeliveries() {
    const pending = state.deliveryItems.filter(r => !r.delivered);
    const delivered = state.deliveryItems.filter(r => r.delivered);
    const pendingPerfumes = pending.reduce((s,r)=>s+Number(r.quantity||0),0);
    const pendingSamples = pending.reduce((s,r)=>s+Number(r.sample_quantity||0),0);
    els.deliverySummary.innerHTML = [
      ['Perfumes pendientes', pendingPerfumes, 'pending'],
      ['Muestras pendientes', pendingSamples, 'pending'],
      ['Perfumes entregados', deliveryUnits(delivered, 'perfumes'), 'done'],
      ['Muestras entregadas', deliveryUnits(delivered, 'samples'), 'done']
    ].map(([label,value,kind]) => `<div class="summary-box delivery-summary-${kind} ${value === 0 ? 'is-zero' : ''}"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');

    els.archiveDeliveryCycleBtn.disabled = pending.length !== 0 || state.deliveryItems.length === 0;
    renderDeliveryRecipients();
    renderDeliveryRecipientHeader();
    renderDeliverySelectionBar();

    if (!state.selectedDeliveryRecipient) {
      els.deliveryCount.textContent = '';
      els.deliveryList.innerHTML = '';
      return;
    }

    const rows = state.deliveryItems.filter(deliveryMatches);
    const units = deliveryUnits(rows);
    els.deliveryCount.textContent = deliveryUnitText(units);

    if (!rows.length) {
      els.deliveryList.innerHTML = `<div class="empty-state">${state.deliveryFilter === 'pending' ? `No quedan ${state.deliveryType === 'samples' ? 'muestras' : 'perfumes'} pendientes para esta persona.` : 'No hay resultados con este filtro.'}</div>`;
      return;
    }

    const groups = new Map();
    for (const row of rows) {
      const key = `${row.perfume_id || row.perfume_name}|${row.presentation || ''}`;
      if (!groups.has(key)) groups.set(key, { name: row.perfume_name, code: row.perfume_code, presentation: row.presentation, rows: [] });
      groups.get(key).rows.push(row);
    }

    els.deliveryList.innerHTML = [...groups.values()].map(group => {
      const qty = group.rows.reduce((s,r)=>s+Number(r.quantity||0),0);
      const samples = group.rows.reduce((s,r)=>s+Number(r.sample_quantity||0),0);
      const presentation = group.presentation === 'dama' ? 'Dama' : (group.presentation === 'caballero' ? 'Caballero' : '');
      const total = state.deliveryType === 'samples' ? samples : qty;
      const selectableRows = group.rows.filter(row => !row.delivered);
      const groupStatus = deliveryVisualStatus(deliveryUnits(selectableRows), deliveryUnits(group.rows.filter(row => row.delivered)));
      const selectedRows = selectableRows.filter(row => state.deliverySelection.has(String(row.delivery_key || '')));
      const hasSelection = selectedRows.length > 0;
      const allSelected = selectableRows.length > 0 && selectedRows.length === selectableRows.length;
      return `<article class="delivery-perfume-card delivery-status-${groupStatus} ${hasSelection ? 'has-selection' : ''} ${allSelected ? 'is-selected' : ''}" aria-selected="${hasSelection ? 'true' : 'false'}">
        <div class="delivery-perfume-head">
          <div><h3>${esc(group.name || 'Perfume')}</h3><p>${esc(group.code || '')}${presentation ? ` · ${esc(presentation)}` : ''}</p></div>
          <div class="delivery-totals"><span><strong>${total}</strong> ${state.deliveryType === 'samples' ? `muestra${total===1?'':'s'}` : `perfume${total===1?'':'s'}`}</span></div>
        </div>
        <div class="delivery-allocations">${group.rows.map(row => {
          const amount = state.deliveryType === 'samples' ? Number(row.sample_quantity || 0) : Number(row.quantity || 0);
          const isReview = row.delivery_kind === 'admin_note_review';
          const isSelected = !row.delivered && state.deliverySelection.has(String(row.delivery_key || ''));
          return `<div class="delivery-allocation ${row.delivered ? 'is-delivered' : ''} ${isSelected ? 'is-selected' : ''} ${isReview ? 'is-warning' : ''}" data-delivery-key="${esc(row.delivery_key)}" data-order-item="${esc(row.order_item_id)}" data-delivery-selectable="${row.delivered ? 'false' : 'true'}">
            ${row.delivered
              ? `<button class="delivery-check is-delivered-check" type="button" data-delivery-toggle="pending" aria-label="Regresar a pendientes">✓</button>`
              : `<button class="delivery-check" type="button" data-delivery-select aria-pressed="${isSelected ? 'true' : 'false'}" aria-label="${isSelected ? 'Quitar de la selección' : 'Seleccionar para entregar'}">${isSelected ? '✓' : ''}</button>`}
            <div class="delivery-allocation-main">
              <div class="delivery-allocation-title"><strong>${esc(deliveryVisibleName(row))}</strong><span>${amount} ${state.deliveryType === 'samples' ? `muestra${amount===1?'':'s'}` : `perfume${amount===1?'':'s'}`}</span></div>
              ${row.delivery_kind === 'direct_client' ? '<p class="delivery-note"><span>Cliente directo</span>Entrega personal</p>' : ''}
              ${row.delivery_kind === 'admin_note_review' ? `<p class="delivery-note delivery-note-warning"><span>Revisar captura</span>La nota no coincide con la cantidad de perfumes: ${esc(row.customer_note || '')}</p>` : ''}
              ${s35DeliveryLine(row) ? `<p class="delivery-note"><span>🏪 ${esc(s35DeliveryLine(row).fayuca_name)}</span>${s35DeliveryLine(row).destination === 'fayuca_extra' ? 'Stock extra' : 'Resurtido'} · ${s35DeliveryLine(row).ownership_mode === 'owned' ? 'inventario propio' : 'consignación'}</p>` : ''}
              <small class="delivery-row-meta"><span class="delivery-row-status">${row.delivered ? 'Entregado' : 'Pendiente'}</span>${row.folio ? ` · ${esc(row.folio)}` : ''}${row.delivered_at ? ` · ${esc(formatDateTime(row.delivered_at))}` : ''}</small>
            </div>
          </div>`;
        }).join('')}</div>
      </article>`;
    }).join('');
  }

  function openDeliveryRecipient(recipientKey) {
    state.deliverySelection.clear();
    state.selectedDeliveryRecipient = recipientKey;
    state.deliveryType = 'perfumes';
    state.deliveryFilter = 'pending';
    state.deliverySearch = '';
    els.deliverySearchInput.value = '';
    els.deliveryStatusFilters.querySelectorAll('[data-delivery-filter]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.deliveryFilter === 'pending'));
    renderDeliveries();
    els.deliveryRecipientWorkspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function backToDeliveryRecipients() {
    state.deliverySelection.clear();
    state.selectedDeliveryRecipient = null;
    state.deliverySearch = '';
    els.deliverySearchInput.value = '';
    renderDeliveries();
    els.deliveryRecipientPicker.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function loadDeliveryCycles(force = false) {
    if (!force && state.deliveryCycles.length) { renderDeliveryCyclePicker(); return; }
    setLoading(true, 'Cargando entregas…');
    try {
      const rows = await rpc('admin_get_delivery_cycles_v28');
      state.deliveryCycles = Array.isArray(rows) ? rows : [];
      if (state.selectedDeliveryCycle) {
        state.selectedDeliveryCycle = state.deliveryCycles.find(c => c.cycle_id === state.selectedDeliveryCycle.cycle_id) || null;
      }
      renderDeliveryCyclePicker();
    } finally { setLoading(false); }
  }

  // null = S35 no está instalado: el seguimiento de entregas funciona como siempre.
  // Otra falla se propaga para no marcar una entrega de Fayuca sin su inventario.
  async function s35LoadDeliveryLines(cycleId) {
    try {
      const rows = await rpc('s35_admin_delivery_lines', { p_cycle_id: cycleId });
      return new Map(rows.map(row => [row.order_item_id, row]));
    } catch (error) {
      if (error.code === 'PGRST202') return null;
      throw error;
    }
  }

  // Devuelve false si se canceló al pedir la referencia de pago.
  async function saveDeliveryUnits(rows, delivered) {
    const args = {
      p_delivery_keys: rows.map(row => row.delivery_key),
      p_order_item_ids: rows.map(row => row.order_item_id),
      p_units: rows.map(row => Number(row.quantity || 0) + Number(row.sample_quantity || 0)),
      p_delivered: delivered
    };
    if (!state.s35Delivery) {
      await rpc('admin_set_delivery_units_v28', args);
      return true;
    }
    let reference = null;
    const owned = delivered ? rows.filter(row => s35DeliveryLine(row)?.ownership_mode === 'owned') : [];
    if (owned.length) {
      const units = deliveryUnits(owned, 'perfumes');
      reference = window.prompt(`Inventario propio: ${units} perfume${units === 1 ? '' : 's'} a $200 = $${(units * 200).toLocaleString('es-MX')}. Escribe la referencia del pago ya liquidado:`)?.trim();
      if (!reference) return false;
    }
    await rpc('s35_admin_set_delivery_units', { ...args, p_paid_reference: reference });
    return true;
  }

  async function openDeliveryCycle(cycleId, { scrollToWorkspace = true } = {}) {
    const cycle = state.deliveryCycles.find(c => c.cycle_id === cycleId);
    if (!cycle) return;
    state.selectedDeliveryCycle = cycle;
    setLoading(true, 'Cargando pendientes…');
    try {
      const s35Lines = await s35LoadDeliveryLines(cycleId);
      state.deliveryItems = await rpc('admin_get_delivery_items_v28', { p_cycle_id: cycleId });
      state.s35Delivery = s35Lines;
      state.deliverySelection.clear();
      state.selectedDeliveryRecipient = null;
      state.deliveryType = 'perfumes';
      state.deliveryFilter = 'pending';
      state.deliverySearch = '';
      els.deliverySearchInput.value = '';
      els.deliveryWorkspace.hidden = false;
      els.deliveryCycleTitle.textContent = cycle.cycle_name || 'Entregas';
      els.deliveryCycleMeta.textContent = `${Number(cycle.confirmed_orders)||0} pedidos confirmados · seguimiento iniciado ${cycle.activated_at ? formatDateTime(cycle.activated_at) : ''}`;
      renderDeliveryCyclePicker();
      renderDeliveries();
    } finally { setLoading(false); }

    // Wait until the loading overlay is removed and the new layout is visible.
    // Keep the current scroll position when refreshing; navigate only on opening a cut.
    if (scrollToWorkspace) requestAnimationFrame(() => requestAnimationFrame(() => {
      if (state.selectedDeliveryCycle?.cycle_id !== cycleId ||
          els.deliveriesSection.hidden || els.deliveryWorkspace.hidden) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      els.deliveryWorkspace.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }));
  }

  async function activateDeliveryCycle(cycleId) {
    if (!window.confirm('¿Ya tienes este corte y quieres iniciar el seguimiento de entregas?')) return;
    setLoading(true, 'Iniciando entregas…');
    try {
      await rpc('admin_activate_delivery_cycle', { p_cycle_id: cycleId });
      state.deliveryCycles = [];
      await loadDeliveryCycles(true);
      await openDeliveryCycle(cycleId);
      toast('Seguimiento de entregas iniciado.');
    } finally { setLoading(false); }
  }

  async function refreshDeliveryTracking(cycleId) {
    const [items, cycles, s35Lines] = await Promise.all([
      rpc('admin_get_delivery_items_v28', { p_cycle_id: cycleId }),
      rpc('admin_get_delivery_cycles_v28'),
      s35LoadDeliveryLines(cycleId)
    ]);
    if (state.selectedDeliveryCycle?.cycle_id !== cycleId) return;
    state.deliveryItems = Array.isArray(items) ? items : [];
    state.s35Delivery = s35Lines;
    state.deliveryCycles = Array.isArray(cycles) ? cycles : [];
    state.selectedDeliveryCycle = state.deliveryCycles.find(c => c.cycle_id === cycleId) || state.selectedDeliveryCycle;
    state.deliverySelection.clear();
    renderDeliveryCyclePicker();
    renderDeliveries();
  }

  async function setDeliveryItem(deliveryKey, orderItemId, delivered) {
    const row = state.deliveryItems.find(r => r.delivery_key === deliveryKey && r.order_item_id === orderItemId);
    const cycleId = state.selectedDeliveryCycle?.cycle_id;
    if (!row || !cycleId) return;
    setLoading(true, delivered ? 'Marcando entregado…' : 'Regresando a pendientes…');
    try {
      if (!(await saveDeliveryUnits([row], delivered))) return;
      await refreshDeliveryTracking(cycleId);
      toast(delivered ? 'Entrega marcada.' : 'Volvió a pendientes.');
    } finally { setLoading(false); }
  }

  async function setSelectedDeliveries() {
    if (state.deliveryBatchBusy) return;
    const rows = selectedDeliveryRows();
    const cycleId = state.selectedDeliveryCycle?.cycle_id;
    if (!rows.length || !cycleId) return;
    const units = deliveryUnits(rows);
    const unitText = deliveryUnitText(units);

    state.deliveryBatchBusy = true;
    renderDeliverySelectionBar();
    setLoading(true, `Marcando ${unitText}…`);
    try {
      if (!(await saveDeliveryUnits(rows, true))) return;
      await refreshDeliveryTracking(cycleId);
      toast(`Entrega registrada: ${unitText}.`);
    } finally {
      state.deliveryBatchBusy = false;
      setLoading(false);
      renderDeliverySelectionBar();
    }
  }

  async function archiveDeliveryCycle() {
    const cycleId = state.selectedDeliveryCycle?.cycle_id;
    if (!cycleId) return;
    if (!window.confirm('¿Archivar este ciclo de entregas? Los pedidos originales seguirán intactos en Historial.')) return;
    setLoading(true, 'Archivando entregas…');
    try {
      await rpc(state.s35Delivery ? 's35_admin_archive_delivery_cycle' : 'admin_archive_delivery_cycle_v28', { p_cycle_id: cycleId });
      state.selectedDeliveryCycle = null;
      state.selectedDeliveryRecipient = null;
      state.deliverySelection.clear();
      state.deliveryItems = [];
      state.deliveryCycles = [];
      els.deliveryWorkspace.hidden = true;
      await loadDeliveryCycles(true);
      toast('Ciclo de entregas archivado.');
    } finally { setLoading(false); }
  }

  function recentCycleFirst(a, b) {
    return String(b.order_day || '').localeCompare(String(a.order_day || '')) || (new Date(b.cutoff_at).getTime() - new Date(a.cutoff_at).getTime());
  }

  function orderedCycles() {
    return [...state.cycles].sort((a, b) => new Date(a.cutoff_at) - new Date(b.cutoff_at));
  }

  function getNextCycle() {
    const now = Date.now();
    return orderedCycles().find(c => new Date(c.cutoff_at).getTime() >= now) || null;
  }

  function renderOverview() {
    const next = getNextCycle();
    if (!next) {
      els.nextCycleName.textContent = 'Sin próximo corte';
      els.nextCycleCutoff.textContent = '—';
      els.metricOrders.textContent = '0';
      els.metricPerfumes.textContent = '0';
      els.metricSamples.textContent = '0';
      return;
    }
    els.nextCycleName.textContent = next.cycle_name || '—';
    els.nextCycleCutoff.textContent = `Corte: ${formatDateTime(next.cutoff_at)}`;
    els.metricOrders.textContent = next.confirmed_orders ?? 0;
    els.metricPerfumes.textContent = next.total_perfumes ?? 0;
    els.metricSamples.textContent = next.total_samples ?? 0;
  }

  function cycleStatus(cycle) {
    const nextId = getNextCycle()?.cycle_id;
    const cutoff = new Date(cycle.cutoff_at).getTime();
    if (cycle.cycle_id === nextId) return { label: 'PRÓXIMO', className: 'status-next' };
    if (cycle.is_open && cutoff >= Date.now()) return { label: 'ABIERTO', className: 'status-open' };
    return { label: 'CERRADO', className: 'status-closed' };
  }

  function cycleMatches(cycle) {
    const now = Date.now();
    const cutoff = new Date(cycle.cutoff_at).getTime();
    if (state.filter === 'orders' && Number(cycle.confirmed_orders) <= 0) return false;
    if (state.filter === 'upcoming' && cutoff < now) return false;
    if (state.filter === 'closed' && cutoff >= now) return false;
    const query = state.cycleSearch.trim().toLowerCase();
    if (!query) return true;
    const haystack = `${cycle.cycle_name || ''} ${cycle.cycle_type || ''} ${cycle.reason || ''} ${formatDate(cycle.order_day)} ${formatDateTime(cycle.cutoff_at)}`.toLowerCase();
    return haystack.includes(query);
  }

  function renderCycles() {
    const list = state.cycles.filter(cycleMatches).sort(recentCycleFirst);
    els.cyclesCount.textContent = `${list.length} ${list.length === 1 ? 'corte' : 'cortes'}`;
    const visible = list.slice(0, state.filter === 'all' ? 120 : 40);
    if (!visible.length) {
      els.cyclesList.innerHTML = '<div class="empty-state">No hay cortes que coincidan con este filtro.</div>';
      return;
    }
    els.cyclesList.innerHTML = visible.map(cycle => {
      const status = cycleStatus(cycle);
      const extraordinary = cycle.cycle_type === 'extraordinary';
      return `
      <article class="cycle-card ${extraordinary ? 'is-extraordinary' : ''}" data-cycle-id="${esc(cycle.cycle_id)}">
        <div class="card-top">
          <div>
            <h3 class="card-title">${esc(cycle.cycle_name)}</h3>
            <p class="card-sub">Pedido: ${esc(formatDate(cycle.order_day))}<br>Corte: ${esc(formatDateTime(cycle.cutoff_at))}</p>
            ${extraordinary ? `<div class="cycle-kind-row"><span class="cycle-kind-badge extraordinary">Extraordinario</span></div>${cycle.reason ? `<p class="cycle-reason">${esc(cycle.reason)}</p>` : ''}` : ''}
          </div>
          <span class="status-pill ${status.className}">${status.label}</span>
        </div>
        <div class="stats-row">
          <div class="stat"><strong>${Number(cycle.confirmed_orders)||0}</strong><span>PEDIDOS</span></div>
          <div class="stat"><strong>${Number(cycle.reseller_count)||0}</strong><span>USUARIOS</span></div>
          <div class="stat"><strong>${Number(cycle.total_perfumes)||0}</strong><span>PERFUMES</span></div>
          <div class="stat"><strong>${Number(cycle.total_samples)||0}</strong><span>MUESTRAS</span></div>
        </div>
        <div class="card-actions"><button class="btn btn-primary" type="button" data-action="open-cycle">Ver pedidos</button></div>
      </article>`;
    }).join('');
  }

  function localDateTimeInputValue(date) {
    const pad = value => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function openExtraCycleModal() {
    if (!els.extraCycleModal) return;
    const now = new Date();
    const cutoff = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    cutoff.setMinutes(Math.ceil(cutoff.getMinutes() / 5) * 5, 0, 0);
    const orderDay = new Date(cutoff);
    orderDay.setDate(orderDay.getDate() + 1);
    els.extraCycleCutoff.value = localDateTimeInputValue(cutoff);
    els.extraCycleOrderDay.value = localDateTimeInputValue(orderDay).slice(0,10);
    els.extraCycleReason.value = '';
    els.extraCycleError.textContent = '';
    els.extraCycleModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeExtraCycleModal() {
    if (!els.extraCycleModal) return;
    els.extraCycleModal.hidden = true;
    els.extraCycleError.textContent = '';
    document.body.style.overflow = '';
  }

  async function createExtraCycle() {
    const cutoffValue = els.extraCycleCutoff.value;
    const orderDay = els.extraCycleOrderDay.value;
    if (!cutoffValue || !orderDay) { els.extraCycleError.textContent = 'Completa la fecha de pedido y el cierre.'; return; }
    const cutoff = new Date(cutoffValue);
    if (Number.isNaN(cutoff.getTime()) || cutoff.getTime() <= Date.now()) { els.extraCycleError.textContent = 'El cierre debe estar en el futuro.'; return; }
    const reason = els.extraCycleReason.value.trim() || null;
    if (!window.confirm(`¿Crear un corte extraordinario que cierre ${formatDateTime(cutoff.toISOString())}?\n\nEl corte regular continuará existiendo por separado.`)) return;
    els.confirmExtraCycleBtn.disabled = true;
    setLoading(true, 'Creando corte extraordinario…');
    try {
      const rows = await rpc('admin_create_extraordinary_cycle', {
        p_order_day: orderDay,
        p_cutoff_at: cutoff.toISOString(),
        p_reason: reason
      });
      closeExtraCycleModal();
      state.cycles = [];
      await loadCycles();
      const created = Array.isArray(rows) ? rows[0] : rows;
      toast(`Corte extraordinario creado${created?.cycle_name ? `: ${created.cycle_name}` : ''}.`);
    } catch (error) {
      els.extraCycleError.textContent = friendlyNetworkError(error).message;
      toast(els.extraCycleError.textContent, true);
    } finally {
      els.confirmExtraCycleBtn.disabled = false;
      setLoading(false);
    }
  }

  async function loadCycles() {
    setLoading(true, 'Cargando cortes…');
    try {
      state.cycles = await rpc('get_admin_cycles_dashboard');
      state.cycles.sort(recentCycleFirst);
      renderOverview();
      renderCycles();
    } finally { setLoading(false); }
  }

  function historyMatches(order) {
    const query = state.historySearch.trim().toLowerCase();
    if (!query) return true;
    const visibleName = order.user_alias || order.user_name || '';
    const haystack = `${order.folio || ''} ${visibleName} ${order.cycle_name || ''} ${formatDateTime(order.confirmed_at)} ${order.status || ''} ${order.cancel_reason || ''}`.toLowerCase();
    return haystack.includes(query);
  }

  function renderHistory() {
    const list = state.history.filter(historyMatches);
    els.historyCount.textContent = `${list.length} ${list.length === 1 ? 'pedido en historial' : 'pedidos en historial'}`;
    if (!list.length) {
      els.historyList.innerHTML = '<div class="empty-state">No hay pedidos que coincidan con la búsqueda.</div>';
      return;
    }
    els.historyList.innerHTML = list.map(order => {
      const cancelled = order.status === 'cancelled';
      const statusLabel = cancelled ? 'CANCELADO' : 'CONFIRMADO';
      const statusClass = cancelled ? 'status-cancelled' : 'status-confirmed';
      const cancelledMeta = cancelled
        ? `<p class="cancelled-meta">Cancelado: ${esc(formatDateTime(order.cancelled_at))}${order.cancel_reason ? `<br>Motivo: ${esc(order.cancel_reason)}` : ''}</p>`
        : '';
      const actions = cancelled
        ? `<button class="btn btn-primary" data-action="detail" type="button">Ver detalle</button><button class="btn btn-restore" data-action="restore" type="button">Restaurar</button>`
        : `<button class="btn btn-primary" data-action="detail" type="button">Ver detalle</button><button class="btn btn-ghost" data-action="user-xlsx" type="button">Excel</button><button class="btn btn-ghost" data-action="user-pdf" type="button">PDF</button>`;
      return `
      <article class="order-card ${cancelled ? 'order-card-cancelled' : ''}" data-order-id="${esc(order.order_id)}">
        <div class="card-top">
          <div><h3 class="card-title">${esc(order.user_alias || order.user_name || 'Usuario')}</h3><p class="card-sub">${esc(order.folio || 'Sin folio')}<br>${esc(order.cycle_name || 'Sin corte')}<br>${esc(formatDateTime(order.confirmed_at))}</p>${cancelledMeta}</div>
          <span class="status-pill ${statusClass}">${statusLabel}</span>
        </div>
        <div class="stats-row stats-row-two">
          <div class="stat"><strong>${Number(order.total_perfumes)||0}</strong><span>PERFUMES</span></div>
          <div class="stat"><strong>${Number(order.total_samples)||0}</strong><span>MUESTRAS</span></div>
        </div>
        <div class="card-actions">${actions}</div>
      </article>`;
    }).join('');
  }

  async function loadHistory(force = false) {
    if (state.history.length && !force) { renderHistory(); return; }
    setLoading(true, 'Cargando historial…');
    try {
      state.history = await rpc('admin_get_order_history');
      renderHistory();
    } finally { setLoading(false); }
  }

  function renderOrders(orders) {
    if (!orders.length) {
      els.ordersList.innerHTML = '<div class="empty-state">Este corte todavía no tiene pedidos confirmados.</div>';
      return;
    }
    els.ordersList.innerHTML = orders.map(order => `
      <article class="order-card" data-order-id="${esc(order.order_id)}">
        <div class="card-top"><div><h3 class="card-title">${esc(order.user_alias || order.user_name || 'Usuario')}</h3><p class="card-sub">${esc(order.folio || 'Sin folio')}<br>${esc(formatDateTime(order.confirmed_at))}</p></div></div>
        <div class="stats-row stats-row-two">
          <div class="stat"><strong>${Number(order.total_perfumes)||0}</strong><span>PERFUMES</span></div>
          <div class="stat"><strong>${Number(order.total_samples)||0}</strong><span>MUESTRAS</span></div>
        </div>
        <div class="card-actions"><button class="btn btn-primary" data-action="detail" type="button">Ver detalle</button><button class="btn btn-ghost" data-action="user-xlsx" type="button">Excel</button><button class="btn btn-ghost" data-action="user-pdf" type="button">PDF</button></div>
      </article>`).join('');
  }

  function renderCycleDownloadActions(cycle) {
    const disabled = Number(cycle.confirmed_orders) <= 0 ? 'disabled' : '';
    els.cycleDownloadActions.innerHTML = `<button class="btn btn-primary" data-cycle-download="xlsx" ${disabled}>Excel proveedor</button><button class="btn btn-ghost" data-cycle-download="pdf" ${disabled}>PDF proveedor</button><button class="btn btn-ghost" data-cycle-download="labeling" ${disabled}>Etiquetado personalizado</button><button class="btn btn-primary" data-cycle-download="manual-order" type="button">Agregar pedido</button>`;
  }

  async function openCycle(cycle) {
    resetLabeling();
    resetManualOrder();
    state.selectedCycle = cycle;
    state.detailOrigin = 'orders';
    showPanelSection('orders');
    els.ordersCycleTitle.textContent = cycle.cycle_name;
    els.ordersCycleMeta.textContent = `${Number(cycle.confirmed_orders)||0} pedidos · ${Number(cycle.total_perfumes)||0} perfumes · ${Number(cycle.total_samples)||0} muestras`;
    renderCycleDownloadActions(cycle);
    setLoading(true, 'Cargando pedidos…');
    try { renderOrders(await rpc('get_admin_cycle_orders', { p_cycle_id: cycle.cycle_id })); }
    catch (error) { toast(error.message, true); }
    finally { setLoading(false); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderDetail(rows, s35Destinations = null) {
    const first = rows[0];
    state.selectedOrderDetail = first || null;
    const totalPerfumes = rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    const totalSamples = rows.reduce((sum, row) => sum + Number(row.sample_quantity || 0), 0);
    els.detailTitle.textContent = first?.folio || 'Detalle del pedido';
    els.detailMeta.textContent = `${first?.user_alias || first?.user_name || 'Usuario'} · ${first?.cycle_name || ''}`;
    els.detailSummary.innerHTML = [
      ['Revendedor', first?.user_alias || first?.user_name || '—'],
      ['Confirmado', formatDateTime(first?.confirmed_at)],
      ['Perfumes', totalPerfumes],
      ['Muestras', totalSamples]
    ].map(([label, value]) => `<div class="summary-box"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
    els.detailTableBody.innerHTML = rows.map(row => `<tr><td>${Number(row.quantity)||0}</td><td>${esc(row.perfume_name)}</td><td>${esc(row.perfume_code)}</td><td>${esc(row.presentation === 'dama' ? 'Dama' : (row.presentation === 'caballero' ? 'Caballero' : '—'))}</td><td>${Number(row.sample_quantity)||0}</td><td>${esc(row.customer_note || '—')}${s35Destinations ? `<div class="s35-admin-destination">${esc(s35Destinations.get(row.item_id) === 'fayuca_restock' ? '🏪 Fayuca · Resurtido' : s35Destinations.get(row.item_id) === 'fayuca_extra' ? '🏪 Fayuca · Stock extra' : 'Pedido habitual')}</div>` : ''}</td></tr>`).join('');
    const isCancelled = state.selectedHistoryOrder?.status === 'cancelled';
    els.detailDownloadActions.innerHTML = isCancelled ? `
      <div class="action-row detail-admin-actions">
        <button class="btn btn-restore" data-detail-action="restore" type="button">Restaurar pedido</button>
      </div>
    ` : `
      <button class="btn btn-primary" data-detail-download="xlsx">Excel individual</button>
      <button class="btn btn-ghost" data-detail-download="pdf">PDF individual</button>
      <button class="btn btn-warning" data-detail-action="reopen" type="button">Reabrir pedido</button>
      <div class="action-row detail-admin-actions">
        <button class="btn btn-ghost" data-detail-action="move" type="button">Mover de corte</button>
        <button class="btn btn-danger" data-detail-action="cancel" type="button">Cancelar pedido</button>
      </div>
    `;
  }

  async function openOrder(orderId, origin = 'orders') {
    state.selectedOrder = orderId;
    state.detailOrigin = origin;
    state.selectedHistoryOrder = origin === 'history' ? (state.history.find(order => order.order_id === orderId) || null) : null;
    showPanelSection('detail');
    els.backToOrders.textContent = origin === 'history' ? '← Historial' : '← Pedidos';
    setLoading(true, 'Cargando detalle…');
    try {
      const rows = await rpc('get_admin_order_detail', { p_order_id: orderId });
      if (!rows.length) throw new Error('El pedido no tiene líneas disponibles.');
      let s35Destinations = null;
      try {
        const tagged = await rpc('s35_my_order_destinations', { p_order_id: orderId });
        if (Array.isArray(tagged)) {
          s35Destinations = new Map(tagged.map(row => [row.order_item_id, row.destination]));
        }
      } catch (error) {
        // Si S35 no está instalado, se conserva intacto el detalle administrativo previo.
        console.warn('S35: clasificación de pedido no disponible.', error);
      }
      renderDetail(rows, s35Destinations);
    } catch (error) {
      toast(error.message, true);
      showPanelSection(origin === 'history' ? 'history' : 'orders');
    } finally { setLoading(false); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function filenameFromDisposition(header, fallback) {
    const match = String(header || '').match(/filename\*?=(?:UTF-8''|\")?([^\";]+)/i);
    return decodeURIComponent(match?.[1] || fallback).replace(/^"|"$/g, '');
  }

  async function downloadEdge(functionName, payload, fallbackName) {
    if (!(await ensureSession())) throw new Error('Tu sesión expiró.');
    setLoading(true, 'Generando archivo…');
    try {
      const res = await request(`/functions/v1/${functionName}`, { method: 'POST', body: payload });
      if (!res.ok) {
        const text = await res.text();
        let message = text;
        try { const json = JSON.parse(text); message = json.error || json.detail || text; } catch {}
        throw new Error(message || `Error ${res.status}`);
      }
      const blob = await res.blob();
      if (!blob.size) throw new Error('El archivo generado llegó vacío.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filenameFromDisposition(res.headers.get('content-disposition'), fallbackName);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Archivo generado correctamente.');
    } finally { setLoading(false); }
  }

  function handleOrderCardAction(event, origin) {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const orderId = btn.closest('[data-order-id]')?.dataset.orderId;
    if (!orderId) return;
    const action = btn.dataset.action;
    if (action === 'detail') openOrder(orderId, origin);
    if (action === 'restore') {
      state.selectedOrder = orderId;
      state.detailOrigin = origin;
      state.selectedHistoryOrder = state.history.find(order => order.order_id === orderId) || null;
      openOrderRestoreModal();
    }
    if (action === 'user-xlsx') downloadEdge('generate-user-order-excel', { order_id: orderId }, 'PRIVE-PEDIDO-INDIVIDUAL.xlsx').catch(e => toast(e.message, true));
    if (action === 'user-pdf') downloadEdge('generate-user-order-pdf', { order_id: orderId }, 'PRIVE-PEDIDO-INDIVIDUAL.pdf').catch(e => toast(e.message, true));
  }

  if (els.setupForm) {
    els.setupForm.addEventListener('submit', event => {
      event.preventDefault();
      els.setupError.textContent = '';
      try {
        const url = normalizeProjectUrl(els.projectUrlInput.value);
        const publishableKey = validatePublishableKey(els.publishableKeyInput.value);
        state.config = { url, publishableKey };
        saveStored(CONFIG_KEY, state.config);
        els.projectUrlInput.value = url;
        els.publishableKeyInput.value = '';
        showView('login');
      } catch (error) {
        els.setupError.textContent = error.message;
      }
    });
  }

  els.loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    els.loginError.textContent = '';
    els.loginBtn.disabled = true;
    try {
      const data = await login(els.emailInput.value.trim(), els.passwordInput.value);
      await verifyAdminProfile();
      els.passwordInput.value = '';
      els.sessionBadge.textContent = data.user?.email || 'Admin';
      await enterAdminApp();
    } catch (error) {
      const friendly = friendlyNetworkError(error);
      if (/acceso administrativo/i.test(friendly.message)) {
        state.session = null;
        clearStored(SESSION_KEY);
      }
      els.loginError.textContent = friendly.message;
    } finally { els.loginBtn.disabled = false; }
  });

  els.logoutBtn.addEventListener('click', async () => {
    setLoading(true, 'Cerrando sesión…');
    try {
      if (state.session?.access_token) {
        await request('/auth/v1/logout', { method: 'POST' }).catch(() => {});
      }
    } finally {
      state.session = null;
      state.history = [];
      clearStored(SESSION_KEY);
      clearStored('prive-admin-session-v1');
      window.location.replace('../portal/');
    }
  });

  if (els.changeConfigBtn) {
    els.changeConfigBtn.addEventListener('click', () => {
      window.location.replace('../portal/');
    });
  }

  els.refreshBtn.addEventListener('click', () => loadCycles().catch(error => toast(friendlyNetworkError(error).message, true)));
  els.historyRefreshBtn.addEventListener('click', () => loadHistory(true).catch(error => toast(friendlyNetworkError(error).message, true)));

  document.querySelectorAll('[data-panel-view]').forEach(button => button.addEventListener('click', async () => {
    const view = button.dataset.panelView;
    document.querySelectorAll('.admin-modal:not([hidden]) .modal-close').forEach(close => close.click());
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (view === 'home' || view === 'account') {
      showPanelSection(view);
      if (view === 'account') loadAccountMonth();
    } else if (view === 'analytics') {
      showPanelSection('analytics');
      await loadAnalytics();
    } else if (view === 'history') {
      showPanelSection('history');
      try { await loadHistory(); } catch (error) { toast(friendlyNetworkError(error).message, true); }
    } else if (view === 'catalog') {
      showPanelSection('catalog');
      try { await loadAdminCatalog(); } catch (error) { toast(friendlyNetworkError(error).message, true); }
    } else if (view === 'users') {
      showPanelSection('users');
      try { await loadUsers(); } catch (error) { toast(friendlyNetworkError(error).message, true); }
    } else if (view === 'deliveries') {
      showPanelSection('deliveries');
      try {
        const current = state.selectedDeliveryCycle?.cycle_id;
        await loadDeliveryCycles(true);
        if (current && state.selectedDeliveryCycle?.cycle_id === current) {
          await openDeliveryCycle(current, { scrollToWorkspace: false });
        } else if (current) {
          els.deliveryWorkspace.hidden = true;
        }
      } catch (error) { toast(friendlyNetworkError(error).message, true); }
    } else {
      showPanelSection('cycles');
    }
  }));


  // Account summary is derived exclusively from the authenticated user's own confirmed history.
  async function loadAccountMonth() {
    const status=$('#accountMonthStatus'), p=$('#accountPerfumes'), m=$('#accountSamples');
    p.textContent='—';m.textContent='—';status.textContent='Cargando tus pedidos…';
    loadS30AccountGoal();
    try {
      const rows=await rpc('get_my_confirmed_order_history');
      const month=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit'});
      const key=month.format(new Date());
      const list=(Array.isArray(rows)?rows:[]).filter(r=>r.confirmed_at && !isNaN(Date.parse(r.confirmed_at)) && month.format(new Date(r.confirmed_at))===key);
      p.textContent=list.reduce((n,r)=>n+Number(r.total_perfumes||0),0);
      m.textContent=list.reduce((n,r)=>n+Number(r.total_samples||0),0);
      status.textContent='Pedidos personales confirmados';
    } catch {status.textContent='No se pudieron cargar tus estadísticas.';}
  }
  async function loadS30AccountGoal() {
    const count=$('#s30AccountGoalCount'),bar=$('#s30AccountGoal');
    count.textContent='— / 15';bar.value=0;
    try{
      const orders=await rpc('get_portal_current_order');
      const order=Array.isArray(orders)?orders[0]:orders;
      if(!order?.order_id)return;
      const rows=await rpc(order.db_status==='confirmed'?'get_confirmed_order_report':'get_portal_order_items',{p_order_id:order.order_id});
      const total=(Array.isArray(rows)?rows:[]).reduce((n,row)=>n+Number(row.quantity||0),0);
      count.textContent=total+' / 15';bar.value=Math.min(15,total);
    } catch {count.textContent='No disponible';}
  }
  const s29FormObserver = new MutationObserver(records => {
    if (records.some(record => !record.target.hidden)) window.scrollTo({top:0,behavior:'auto'});
  });
  document.querySelectorAll('.admin-modal').forEach(page => s29FormObserver.observe(page,{attributes:true,attributeFilter:['hidden']}));

  // S29 · Navigation only. Existing loaders, order state and permissions remain authoritative.
  const appMenu = $('#appMenu');
  const appMenuBtn = $('#appMenuBtn');
  appMenuBtn.addEventListener('click', () => {
    if (!appMenu.open) { appMenu.showModal(); appMenuBtn.setAttribute('aria-expanded', 'true'); }
  });
  $('#appMenuClose').addEventListener('click', () => appMenu.close());
  appMenu.addEventListener('click', event => {
    if (event.target === appMenu) {
      const bounds = appMenu.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) appMenu.close();
    }
  });
  appMenu.addEventListener('close', () => appMenuBtn.setAttribute('aria-expanded', 'false'));
  $('#appMenuLogout').addEventListener('click', () => { appMenu.close(); els.logoutBtn.click(); });

  function appHighlightRows(rows, kind) {
    const list = Array.isArray(rows) ? rows : [];
    return (kind === 'top'
      ? list.filter(row => row.scope === 'Todos').sort((a,b) => Number(a.rank) - Number(b.rank))
      : [...list].sort((a,b) => String(b.added_at || '').localeCompare(String(a.added_at || '')))).slice(0,5);
  }

  function renderAppHighlights(target, rows, kind) {
    target.replaceChildren();
    const visible = appHighlightRows(rows, kind);
    if (!visible.length) {
      const note = document.createElement('p');
      note.textContent = kind === 'top' ? 'Aún no hay un ranking de este mes.' : 'Todavía no hay incorporaciones este mes.';
      target.append(note);
      return;
    }
    visible.forEach(row => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 's29-product';
      const imageWrap = document.createElement('span'); imageWrap.className = 's29-product-img';
      const tag = document.createElement('span'); tag.className = 's29-product-tag'; tag.textContent = kind === 'top' ? '#' + row.rank : 'Nuevo';
      imageWrap.append(tag);
      if (row.image_url) {
        const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
        imageWrap.append(img);
        window.PriveImages.bind(img, row.image_url, failed => failed.remove());
      }
      const name = document.createElement('strong'); name.textContent = row.perfume_name || 'Perfume';
      const designer = document.createElement('small'); designer.textContent = row.designer || 'PRIVÉ';
      const action = document.createElement('span'); action.className = 's29-product-add'; action.textContent = '+ Mi pedido';
      button.append(imageWrap, name, designer, action);
      button.setAttribute('aria-label', 'Agregar ' + (row.perfume_name || 'perfume') + ' a mi pedido');
      button.addEventListener('click', () => {
        const params = new URLSearchParams({entrada:'pedido'});
        if (row.perfume_id) params.set('perfume', row.perfume_id);
        window.location.assign('../portal/?' + params.toString());
      });
      target.append(button);
    });
  }

  async function loadAppHighlights() {
    const today = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Mexico_City', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date());
    const part = kind => today.find(x => x.type === kind)?.value;
    const month = part('year') + '-' + part('month') + '-' + part('day');
    await Promise.allSettled([
      ['appTop','get_public_monthly_bestsellers','top'],
      ['appNew','get_public_monthly_arrivals','new']
    ].map(async ([id, name, kind]) => {
      const target = document.getElementById(id);
      try { renderAppHighlights(target, await rpc(name, {p_month:month}), kind); }
      catch {
        target.replaceChildren();
        const note = document.createElement('p'); note.textContent = 'No pudimos cargar esta sección.';
        const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'btn btn-ghost'; retry.textContent = 'Reintentar';
        retry.addEventListener('click', loadAppHighlights, {once:true}); target.append(note, retry);
      }
    }));
  }

  // S25 V1.3 · Analytics are fetched only on demand, never embedded in public assets.
  let analyticsData=null, analyticsGeneration=0, analyticsExport=[];
  const an=id=>document.getElementById(id);
  const anMoney=n=>Number(n).toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});
  const anNum=n=>Number(n).toLocaleString('es-MX');
  const anSum=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]||0),0);
  const anPrice=id=>Math.max(0,Math.min(100000,Number(an(id).value)||0));
  function anRank(rows,key,measure='units'){
    const m=new Map();
    for(const r of rows){const k=String(r[key]||'Sin dato');m.set(k,(m.get(k)||0)+Number(r[measure]||0));}
    return [...m].filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es'));
  }
  function anTable(headers,rows){
    const wide=headers.length>=4;
    return '<div class="analytics-table-wrap"><table class="analytics-table analytics-cols-'+headers.length+(wide?' analytics-table-stacked':'')+'"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+esc(headers[i]||'')+'"><span class="analytics-cell-value">'+esc(v)+'</span></td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function renderAnalytics(){
    if(!analyticsData)return;
    const from=an('analyticsFrom').value,to=an('analyticsTo').value,user=an('analyticsUser').value,category=an('analyticsCategory').value;
    const valid=r=>(!from||r.month>=from)&&(!to||r.month<=to)&&(!user||r.user_id===user);
    if(from&&to&&from>to){an('analyticsStatus').textContent='La fecha inicial debe ser anterior a la final.';an('analyticsContent').innerHTML='';an('analyticsCsv').disabled=true;an('analyticsPrint').disabled=true;return;}
    const userLabels=new Map(analyticsData.orders.map(r=>[r.user_id,r.distributor]));
    const labelCounts=new Map();for(const label of userLabels.values())labelCounts.set(label,(labelCounts.get(label)||0)+1);
    const userLabel=id=>{const label=userLabels.get(id)||'Sin nombre';return labelCounts.get(label)>1?label+' · '+String(id).slice(0,8):label;};
    const rows=analyticsData.rows.filter(r=>valid(r)&&(!category||r.category===category)).map(r=>({...r,product:(r.designer+' · '+r.name),distributor:userLabel(r.user_id)}));
    const orders=analyticsData.orders.filter(valid),p=anPrice('analyticsPrice'),s=anPrice('analyticsSample');
    const units=anSum(rows,'units'),samples=anSum(rows,'samples'),orderCount=anSum(orders,'orders');
    const categories=['caballero','dama','unisex'];
    const stats=categories.map(c=>[c,anSum(rows.filter(r=>r.category===c),'units')]);
    const months=[...new Set([...rows.map(r=>r.month),...orders.map(r=>r.month)])].sort();
    const monthly=months.map(m=>{const rr=rows.filter(r=>r.month===m);const n=anSum(rr,'units'),q=anSum(rr,'samples');return {month:m,n,q,orders:anSum(orders.filter(r=>r.month===m),'orders'),value:n*p+q*s,c:categories.map(c=>anSum(rr.filter(r=>r.category===c),'units'))};});
    const max=Math.max(1,...monthly.map(r=>r.n));
    const rank=(title,rr,key='product',measure='units',limit=10)=>'<section class="analytics-card"><h3>'+esc(title)+'</h3>'+anTable(['Nombre','Unidades'],anRank(rr,key,measure).slice(0,limit).map(([k,v])=>[k,anNum(v)]))+'</section>';
    const dateParts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Monterrey',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const part=k=>dateParts.find(x=>x.type===k)?.value;
    const currentMonth=part('year')+'-'+part('month'),day=Number(part('day'));
    const complete=monthly.filter(r=>r.month<currentMonth);
    const prev=complete.at(-2),last=complete.at(-1);
    const nextMonth=m=>{const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n,1)).toISOString().slice(0,7);};
    const growth=prev&&last&&nextMonth(prev.month)===last.month&&prev.n>0?((last.n/prev.n-1)*100).toFixed(1)+'%':'—';
    const best=complete.slice().sort((a,b)=>b.n-a.n||b.month.localeCompare(a.month))[0];
    const current=monthly.find(r=>r.month===currentMonth);
    const days=new Date(Date.UTC(Number(part('year')),Number(part('month')),0)).getUTCDate();
    const projection=current&&day?Math.round(current.n/day*days):null;
    const yearly=[...new Set(monthly.map(r=>r.month.slice(0,4)))].sort().map(y=>{const rr=monthly.filter(r=>r.month.startsWith(y));return [y,anNum(anSum(rr,'n')),anNum(anSum(rr,'q')),anMoney(anSum(rr,'value'))];});
    const cards=[['Perfumes',anNum(units)],['Muestras',anNum(samples)],['Pedidos (todas las categorías)',anNum(orderCount)],['Importe estimado',anMoney(units*p+samples*s)],['Perfumes por pedido',!category&&orderCount?(units/orderCount).toFixed(1):'—'],['Variación últimos meses completos',growth],['Mejor mes completo (filtro actual)',best?best.month+' · '+anNum(best.n):'—'],['Proyección lineal mes actual',projection===null?'—':anNum(projection)+' perfumes']];
    an('analyticsContent').innerHTML='<div class="analytics-grid">'+cards.map(([k,v])=>'<article class="metric-card"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></article>').join('')+'</div>'+
      '<section class="analytics-card"><h3>Ventas por categoría original</h3>'+anTable(['Categoría','Perfumes','Participación'],stats.map(([c,n])=>[c,anNum(n),units?(100*n/units).toFixed(1)+'%':'0%']))+'<p class="muted">Unisex para caballero: '+anNum(anSum(rows.filter(r=>r.category==='unisex'&&r.presentation==='caballero'),'units'))+' · Unisex para dama: '+anNum(anSum(rows.filter(r=>r.category==='unisex'&&r.presentation==='dama'),'units'))+'</p></section>'+
      '<section class="analytics-card"><h3>Historial mensual</h3><div class="analytics-bars">'+monthly.map(r=>'<div><span>'+esc(r.month)+'</span><div class="analytics-track"><i style="width:'+Math.max(0,Math.min(100,100*r.n/max))+'%"></i></div><strong>'+anNum(r.n)+'</strong></div>').join('')+'</div>'+anTable(['Mes','Caballero','Dama','Unisex','Perfumes','Muestras','Estimado'],monthly.slice().reverse().map(r=>[r.month,...r.c.map(anNum),anNum(r.n),anNum(r.q),anMoney(r.value)]))+'<p class="muted">Variación entre meses completos consecutivos. Proyección lineal orientativa; no garantiza ventas futuras.</p></section>'+ '<section class="analytics-card"><h3>Resumen anual (periodo filtrado)</h3>'+anTable(['Año','Perfumes','Muestras','Estimado'],yearly)+'</section>'+
      '<div class="analytics-ranks">'+rank('Top general',rows)+categories.map(c=>rank('Top '+c,rows.filter(r=>r.category===c))).join('')+rank('Diseñadores',rows,'designer')+rank('Distribuidores',rows,'distributor')+rank('Muestras más solicitadas',rows,'product','samples')+'</div>'+
      '<section class="analytics-card"><h3>Rendimiento por día de surtido</h3>'+anTable(['Día','Perfumes','Muestras'],[['Lunes',1],['Viernes',5],['Otros',0]].map(([label,d])=>{const rr=rows.filter(r=>d?Number(r.weekday)===d:![1,5].includes(Number(r.weekday)));return [label,anNum(anSum(rr,'units')),anNum(anSum(rr,'samples'))];}))+'</section>';
    analyticsExport=[['Mes','Caballero','Dama','Unisex','Perfumes','Muestras','Importe estimado MXN'],...monthly.map(r=>[r.month,...r.c,r.n,r.q,r.value])];
    an('analyticsStatus').textContent=rows.length?'Datos de pedidos confirmados.':'No hay pedidos en este intervalo.';
    an('analyticsCsv').disabled=false;an('analyticsPrint').disabled=false;
  }
  async function loadAnalytics(){
    const token=++analyticsGeneration;
    analyticsData=null;analyticsExport=[];
    an('analyticsStatus').textContent='Cargando analíticas…';an('analyticsContent').innerHTML='';an('analyticsCsv').disabled=true;an('analyticsPrint').disabled=true;
    try{
      await verifyAdminProfile();
      const data=await rpc('admin_sales_analytics');
      if(token!==analyticsGeneration||!state.session)return;
      if(!Array.isArray(data?.rows)||!Array.isArray(data?.orders))throw new Error('Respuesta de analíticas inválida.');
      analyticsData=data;
      const select=an('analyticsUser'),old=select.value;
      select.replaceChildren(new Option('Todos',''));
      const users=new Map(data.orders.map(r=>[r.user_id,r.distributor]));
      const counts=new Map();for(const label of users.values())counts.set(label,(counts.get(label)||0)+1);
      for(const [id,label] of [...users].sort((a,b)=>a[1].localeCompare(b[1],'es')))select.add(new Option(counts.get(label)>1?label+' · '+String(id).slice(0,8):label,id));
      select.value=users.has(old)?old:'';
      renderAnalytics();
    }catch(e){if(token===analyticsGeneration){analyticsData=null;an('analyticsStatus').textContent=friendlyNetworkError(e).message;}}
  }
  for(const id of ['analyticsFrom','analyticsTo','analyticsUser','analyticsCategory','analyticsPrice','analyticsSample'])an(id).addEventListener('input',renderAnalytics);
  an('analyticsRefresh').addEventListener('click',loadAnalytics);
  an('analyticsCsv').addEventListener('click',()=>{
    if(!analyticsData)return;
    const cell=v=>'"'+String(v).replace(/"/g,'""')+'"';
    const blob=new Blob(['\ufeff'+analyticsExport.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='PRIVE-ANALITICAS.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  an('analyticsPrint').addEventListener('click',()=>{if(analyticsData)window.print();});
  els.logoutBtn.addEventListener('click',()=>{analyticsGeneration++;analyticsData=null;analyticsExport=[];an('analyticsContent').replaceChildren();an('analyticsCsv').disabled=true;an('analyticsPrint').disabled=true;});

  els.deliveriesRefreshBtn.addEventListener('click', () => {
    state.deliveryCycles = [];
    const current = state.selectedDeliveryCycle?.cycle_id;
    loadDeliveryCycles(true).then(() => current ? openDeliveryCycle(current, { scrollToWorkspace: false }) : null).catch(error => toast(friendlyNetworkError(error).message, true));
  });
  els.deliveryCyclePicker.addEventListener('click', event => {
    const btn = event.target.closest('[data-delivery-action]');
    if (!btn) return;
    const cycleId = btn.closest('[data-delivery-cycle]')?.dataset.deliveryCycle;
    if (!cycleId) return;
    if (btn.dataset.deliveryAction === 'activate') activateDeliveryCycle(cycleId).catch(error => toast(friendlyNetworkError(error).message, true));
    if (btn.dataset.deliveryAction === 'open') openDeliveryCycle(cycleId).catch(error => toast(friendlyNetworkError(error).message, true));
  });
  els.deliveryRecipientPicker.addEventListener('click', event => {
    const btn = event.target.closest('[data-delivery-recipient]');
    if (!btn) return;
    openDeliveryRecipient(btn.dataset.deliveryRecipient);
  });
  els.backToDeliveryRecipients.addEventListener('click', backToDeliveryRecipients);
  els.deliveryTypeFilters.addEventListener('click', event => {
    const btn = event.target.closest('[data-delivery-type]');
    if (!btn) return;
    state.deliverySelection.clear();
    state.deliveryType = btn.dataset.deliveryType;
    renderDeliveries();
  });
  els.deliveryStatusFilters.addEventListener('click', event => {
    const btn = event.target.closest('[data-delivery-filter]');
    if (!btn) return;
    state.deliverySelection.clear();
    state.deliveryFilter = btn.dataset.deliveryFilter;
    els.deliveryStatusFilters.querySelectorAll('[data-delivery-filter]').forEach(node => node.classList.toggle('is-active', node === btn));
    renderDeliveries();
  });
  els.deliverySearchInput.addEventListener('input', () => {
    state.deliverySelection.clear();
    state.deliverySearch = els.deliverySearchInput.value;
    renderDeliveries();
  });
  els.selectAllDeliveryBtn.addEventListener('click', selectAllDeliveries);
  els.clearDeliverySelectionBtn.addEventListener('click', () => clearDeliverySelection());
  els.markSelectedDeliveredBtn.addEventListener('click', () => {
    setSelectedDeliveries().catch(error => toast(friendlyNetworkError(error).message, true));
  });
  els.deliveryList.addEventListener('click', event => {
    const toggleBtn = event.target.closest('[data-delivery-toggle]');
    if (toggleBtn) {
      const allocation = toggleBtn.closest('[data-delivery-key]');
      const deliveryKey = allocation?.dataset.deliveryKey;
      const orderItemId = allocation?.dataset.orderItem;
      if (!deliveryKey || !orderItemId) return;
      setDeliveryItem(deliveryKey, orderItemId, toggleBtn.dataset.deliveryToggle === 'delivered').catch(error => toast(friendlyNetworkError(error).message, true));
      return;
    }

    const allocation = event.target.closest('[data-delivery-key][data-delivery-selectable="true"]');
    if (!allocation || state.deliveryBatchBusy) return;
    const deliveryKey = allocation.dataset.deliveryKey;
    if (!deliveryKey) return;
    if (state.deliverySelection.has(deliveryKey)) state.deliverySelection.delete(deliveryKey);
    else state.deliverySelection.add(deliveryKey);
    renderDeliveries();
  });
  els.archiveDeliveryCycleBtn.addEventListener('click', () => archiveDeliveryCycle().catch(error => toast(friendlyNetworkError(error).message, true)));

  els.newPerfumeBtn.addEventListener('click', () => openPerfumeModal());
  els.closePerfumeAdminModal.addEventListener('click', closePerfumeModal);
  els.perfumeAdminModal.querySelectorAll('[data-close-perfume-modal]').forEach(node => node.addEventListener('click', closePerfumeModal));
  els.perfumeAdminForm.addEventListener('submit', savePerfume);
  els.perfumeSourceUrlInput.addEventListener('input', () => {
    state.lastFragranticaImageUrl = null;
    updateSourceStatus();
  });
  els.fragranticaAutofillBtn.addEventListener('click', async () => {
    els.perfumeAdminError.textContent = '';
    els.fragranticaAutofillBtn.disabled = true;
    try {
      setLoading(true, 'Leyendo ficha de Fragrantica…');
      await fetchFragranticaPreview({ applyText: true, loadImage: true });
      toast(state.pendingPerfumeImage ? 'Ficha e imagen encontradas. Revisa los datos antes de guardar.' : 'Ficha encontrada. Revisa los datos y completa la imagen si hace falta.');
    } catch (error) {
      els.perfumeAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.perfumeAdminError.textContent, true);
      updateSourceStatus();
    } finally {
      setLoading(false);
      els.fragranticaAutofillBtn.disabled = false;
    }
  });
  els.restoreFragranticaImageBtn.addEventListener('click', async () => {
    els.perfumeAdminError.textContent = '';
    try {
      setLoading(true, 'Recuperando imagen de Fragrantica…');
      await fetchFragranticaPreview({ applyText: false, loadImage: true });
      if (!state.pendingPerfumeImage) throw new Error('La ficha no devolvió una imagen. Usa pegado o archivo manual.');
      toast('Imagen de Fragrantica restaurada.');
    } catch (error) {
      els.perfumeAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.perfumeAdminError.textContent, true);
    } finally {
      setLoading(false);
    }
  });
  els.removePerfumeImageBtn.addEventListener('click', removePerfumeImageFromForm);
  [els.perfumeDesignerInput, els.perfumeNameInput].forEach(input => input.addEventListener('input', () => {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const normalized = normalizePerfumeText(input.value);
    if (input.value !== normalized) {
      input.value = normalized;
      if (start !== null && end !== null) input.setSelectionRange(start, end);
    }
  }));
  els.perfumeCodeInput.addEventListener('input', () => {
    const normalized = normalizePerfumeCode(els.perfumeCodeInput.value);
    if (els.perfumeCodeInput.value !== normalized) els.perfumeCodeInput.value = normalized;

    syncCategoryFromCode();

    const code = normalizePerfumeCode(els.perfumeCodeInput.value);
    if (state.pendingPerfumeImage) {
      const originText = state.pendingPerfumeImageSource === 'fragrantica' ? 'Traída de Fragrantica' : 'Imagen manual';
      els.perfumeImagePreviewTitle.textContent = code ? 'Imagen lista' : 'Vista previa de la botella';
      els.perfumeImagePreviewHint.textContent = code
        ? `${originText} y convertida a WEBP · se guardará como ${code}.webp`
        : `${originText} y convertida a WEBP · escribe la clave privada para definir el nombre del archivo`;
    }
    updateImagePasteState();
  });

  els.perfumeCategoryInput.addEventListener('change', () => {
    state.categoryManuallyEdited = true;
  });
  els.perfumeImagePasteZone.addEventListener('click', () => {
    if (!normalizePerfumeCode(els.perfumeCodeInput.value)) {
      els.perfumeAdminError.textContent = 'Primero escribe la clave privada.';
      els.perfumeCodeInput.focus();
      return;
    }
    els.perfumeImagePasteZone.focus();
  });
  els.perfumeImagePasteZone.addEventListener('beforeinput', event => event.preventDefault());
  els.perfumeImagePasteZone.addEventListener('keydown', event => {
    const pasteShortcut = (event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'v';
    if (!pasteShortcut && event.key !== 'Tab') event.preventDefault();
  });
  els.perfumeAdminModal.addEventListener('paste', async event => {
    if (els.perfumeAdminModal.hidden) return;
    const items = Array.from(event.clipboardData?.items || []);
    const imageItem = items.find(item => item.kind === 'file' && String(item.type || '').startsWith('image/'));
    if (!imageItem) {
      if (event.target === els.perfumeImagePasteZone || els.perfumeImagePasteZone.contains(event.target)) {
        event.preventDefault();
        els.perfumeAdminError.textContent = 'Copia la imagen del perfume, no texto ni una dirección web.';
      }
      return;
    }
    event.preventDefault();
    els.perfumeAdminError.textContent = '';
    try {
      setLoading(true, 'Preparando imagen…');
      await setPendingPerfumeImage(imageItem.getAsFile(), 'pegada', 'manual');
      toast(`Imagen lista · ${normalizePerfumeCode(els.perfumeCodeInput.value)}.webp`);
    } catch (error) {
      els.perfumeAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.perfumeAdminError.textContent, true);
    } finally {
      setLoading(false);
    }
  });
  els.perfumeImageInput.addEventListener('change', async () => {
    const file = els.perfumeImageInput.files?.[0];
    if (!file) return;
    els.perfumeAdminError.textContent = '';
    try {
      setLoading(true, 'Preparando imagen…');
      await setPendingPerfumeImage(file, 'archivo', 'manual');
    } catch (error) {
      els.perfumeAdminError.textContent = friendlyNetworkError(error).message;
      toast(els.perfumeAdminError.textContent, true);
      els.perfumeImageInput.value = '';
    } finally {
      setLoading(false);
    }
  });
  els.catalogAdminSearchInput.addEventListener('input', () => {
    state.catalogSearch = els.catalogAdminSearchInput.value;
    renderAdminCatalog();
  });
  els.catalogAvailabilityFilters.addEventListener('click', event => {
    const btn = event.target.closest('[data-catalog-filter]');
    if (!btn) return;
    state.catalogFilter = btn.dataset.catalogFilter || 'all';
    els.catalogAvailabilityFilters.querySelectorAll('[data-catalog-filter]').forEach(node => node.classList.toggle('is-active', node === btn));
    renderAdminCatalog();
  });
  els.catalogAdminList.addEventListener('click', event => {
    const btn = event.target.closest('[data-catalog-action]');
    if (!btn) return;
    const card = btn.closest('[data-catalog-id]');
    const item = state.catalog.find(row => row.id === card?.dataset.catalogId);
    if (!item) return;
    if (btn.dataset.catalogAction === 'edit') openPerfumeModal(item);
    if (btn.dataset.catalogAction === 'availability') changePerfumeAvailability(item, btn.dataset.nextStatus);
    if (btn.dataset.catalogAction === 'catalog-active') changePerfumeCatalogActive(item, btn.dataset.nextActive === 'true');
  });


  els.newUserBtn.addEventListener('click', () => openUserModal());
  els.closeUserAdminModal.addEventListener('click', closeUserModal);
  els.userAdminModal.querySelectorAll('[data-close-user-modal]').forEach(node => node.addEventListener('click', closeUserModal));
  els.userAdminForm.addEventListener('submit', saveUser);
  els.usersSearchInput.addEventListener('input', () => { state.usersSearch = els.usersSearchInput.value; renderUsers(); });
  els.usersRoleFilters.addEventListener('click', event => {
    const btn = event.target.closest('[data-users-filter]');
    if (!btn) return;
    state.usersFilter = btn.dataset.usersFilter || 'all';
    els.usersRoleFilters.querySelectorAll('[data-users-filter]').forEach(node => node.classList.toggle('is-active', node === btn));
    renderUsers();
  });
  els.usersList.addEventListener('click', event => {
    const btn = event.target.closest('[data-user-action]');
    if (!btn) return;
    const card = btn.closest('[data-user-id]');
    const item = state.users.find(row => row.id === card?.dataset.userId);
    if (!item) return;
    if (btn.dataset.userAction === 'edit') openUserModal(item);
    if (btn.dataset.userAction === 'password') openPasswordModal(item);
  });
  els.closePasswordAdminModal.addEventListener('click', closePasswordModal);
  els.passwordAdminModal.querySelectorAll('[data-close-password-modal]').forEach(node => node.addEventListener('click', closePasswordModal));
  els.passwordAdminForm.addEventListener('submit', savePassword);

  document.querySelectorAll('[data-cycle-filter]').forEach(button => button.addEventListener('click', () => {
    state.filter = button.dataset.cycleFilter;
    document.querySelectorAll('[data-cycle-filter]').forEach(b => b.classList.toggle('is-active', b === button));
    renderCycles();
  }));

  els.cycleSearchInput.addEventListener('input', () => {
    state.cycleSearch = els.cycleSearchInput.value;
    renderCycles();
  });

  els.historySearchInput.addEventListener('input', () => {
    state.historySearch = els.historySearchInput.value;
    renderHistory();
  });

  els.cyclesList.addEventListener('click', event => {
    const btn = event.target.closest('[data-action="open-cycle"]');
    if (!btn) return;
    const card = btn.closest('[data-cycle-id]');
    const cycle = state.cycles.find(c => c.cycle_id === card.dataset.cycleId);
    if (cycle) openCycle(cycle);
  });

  els.ordersList.addEventListener('click', event => handleOrderCardAction(event, 'orders'));
  els.historyList.addEventListener('click', event => handleOrderCardAction(event, 'history'));


  let labelRows=[],labelSelected=new Set(),labelCycle=null,labelGeneration=0,labelBusy=false;
  const labelEl=id=>document.getElementById(id);
  function resetLabeling(){
    labelGeneration++;labelRows=[];labelSelected.clear();labelCycle=null;labelEl('labelingPanel').hidden=true;
    labelEl('labelOrders').replaceChildren();labelEl('labelSummary').textContent='';
  }
  function renderLabeling(){
    const selected=labelRows.filter(r=>labelSelected.has(r.order_id));
    const groups=new Map();
    for(const r of labelRows){if(!groups.has(r.user_id))groups.set(r.user_id,[]);groups.get(r.user_id).push(r);}
    labelEl('labelOrders').innerHTML=[...groups.values()].map(group=>{
      const name=group[0].user_alias||group[0].user_name||'Usuario';
      return '<fieldset class="label-group"><legend>'+esc(name)+'</legend><label><input type="checkbox" data-label-user="'+esc(group[0].user_id)+'" '+(group.every(r=>labelSelected.has(r.order_id))?'checked':'')+'> Incluir todos los pedidos de esta cuenta</label>'+group.map(r=>'<label class="label-order"><input type="checkbox" data-label-order="'+esc(r.order_id)+'" '+(labelSelected.has(r.order_id)?'checked':'')+'><span>'+esc(r.folio||'Sin folio')+' · '+Number(r.total_perfumes||0)+' perfumes · '+Number(r.total_samples||0)+' muestras</span></label>').join('')+'</fieldset>';
    }).join('');
    for(const checkbox of labelEl('labelOrders').querySelectorAll('[data-label-user]')){
      const group=groups.get(checkbox.dataset.labelUser);checkbox.indeterminate=group.some(r=>labelSelected.has(r.order_id))&&!group.every(r=>labelSelected.has(r.order_id));
    }
    const units=selected.reduce((s,r)=>s+Number(r.total_perfumes||0),0),samples=selected.reduce((s,r)=>s+Number(r.total_samples||0),0);
    labelEl('labelSummary').textContent=selected.length+' de '+labelRows.length+' pedidos · '+units+' perfumes · '+samples+' muestras';
    labelEl('labelPdf').disabled=labelEl('labelExcel').disabled=labelBusy||!selected.length;
  }
  async function openLabeling(){
    resetLabeling();const generation=labelGeneration,cycle=state.selectedCycle?.cycle_id;if(!cycle)return;
    const rows=await rpc('get_admin_cycle_orders',{p_cycle_id:cycle});
    if(generation!==labelGeneration||cycle!==state.selectedCycle?.cycle_id)return;
    labelRows=Array.isArray(rows)?rows:[];labelSelected=new Set(labelRows.map(r=>r.order_id));labelCycle=cycle;
    labelEl('labelingPanel').hidden=false;renderLabeling();labelEl('labelingPanel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  labelEl('labelOrders').addEventListener('change',e=>{
    const t=e.target;if(t.dataset.labelOrder){if(t.checked)labelSelected.add(t.dataset.labelOrder);else labelSelected.delete(t.dataset.labelOrder);}
    else if(t.dataset.labelUser){for(const r of labelRows.filter(r=>r.user_id===t.dataset.labelUser)){if(t.checked)labelSelected.add(r.order_id);else labelSelected.delete(r.order_id);}}
    renderLabeling();
  });
  labelEl('labelAll').addEventListener('click',()=>{labelSelected=new Set(labelRows.map(r=>r.order_id));renderLabeling();});
  labelEl('labelNone').addEventListener('click',()=>{labelSelected.clear();renderLabeling();});
  labelEl('labelClose').addEventListener('click',resetLabeling);
  async function exportLabeling(kind){
    if(labelBusy||!labelCycle||labelCycle!==state.selectedCycle?.cycle_id||!labelSelected.size)return;
    labelBusy=true;renderLabeling();
    try{await downloadEdge('generate-labeling-'+kind,{cycle_id:labelCycle,order_ids:[...labelSelected]},'PRIVE-ETIQUETADO.'+(kind==='pdf'?'pdf':'xlsx'));}
    catch(e){toast(e.message,true);}finally{labelBusy=false;renderLabeling();}
  }
  labelEl('labelPdf').addEventListener('click',()=>exportLabeling('pdf'));
  labelEl('labelExcel').addEventListener('click',()=>exportLabeling('excel'));
  els.logoutBtn.addEventListener('click',resetLabeling);


  // Administrative capture: never impersonate the distributor or expose a key in the cart.
  const mo=id=>document.getElementById(id);
  let manualCycle=null,manualRows=[],manualCatalog=[],manualGeneration=0,manualBusy=false,manualRequest=null;
  function resetManualOrder(){
    manualGeneration++;manualCycle=null;manualRows=[];manualCatalog=[];manualRequest=null;
    mo('manualOrderPanel').hidden=true;mo('manualOrderForm').reset();
    mo('manualOrderLines').replaceChildren();mo('manualOrderResults').replaceChildren();
    mo('manualOrderError').textContent='';mo('manualOrderSummary').textContent='';mo('manualOrderSubmit').disabled=true;
  }
  function renderManualResults(){
    const terms=normalizeSearch(mo('manualOrderSearch').value).split(/\s+/).filter(Boolean);
    if(!terms.length){mo('manualOrderResults').replaceChildren();return;}
    const found=manualCatalog.filter(p=>terms.every(t=>normalizeSearch([p.name,p.designer,p.code,p.category].join(' ')).includes(t))).slice(0,16);
    mo('manualOrderResults').innerHTML=found.length?found.map(p=>'<button type="button" class="manual-result" data-manual-add="'+esc(p.id)+'"><strong>'+esc(p.name)+'</strong><small>'+esc(p.designer||'')+' · '+esc(p.category||'')+'</small><span>＋</span></button>').join(''):'<p class="muted">No hay perfumes disponibles con esa búsqueda.</p>';
  }
  function updateManualSummary(){
    const n=manualRows.reduce((s,r)=>s+r.quantity,0),m=manualRows.reduce((s,r)=>s+r.sample_quantity,0);
    mo('manualOrderSummary').textContent=n+' perfumes · '+m+' muestras';
    mo('manualOrderSubmit').disabled=manualBusy||!manualRows.length||!mo('manualOrderUser').value||manualRows.some(r=>!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>999||!Number.isInteger(r.sample_quantity)||r.sample_quantity<0||r.sample_quantity>999||(r.unisex&&!r.presentation));
  }
  function renderManualLines(){
    mo('manualOrderLines').innerHTML=manualRows.map((r,i)=>'<article class="manual-line" data-manual-index="'+i+'"><div class="row"><strong>'+esc(r.name)+'</strong><button class="btn btn-ghost" type="button" data-manual-remove>Quitar</button></div><small class="muted">'+esc(r.designer)+'</small>'+(r.unisex?'<label>Presentación<select data-manual-field="presentation" required><option value="">Selecciona</option><option value="caballero" '+(r.presentation==='caballero'?'selected':'')+'>Caballero</option><option value="dama" '+(r.presentation==='dama'?'selected':'')+'>Dama</option></select></label>':'')+'<div class="manual-quantities"><label>Perfumes<input type="number" min="1" max="999" step="1" required data-manual-field="quantity" value="'+r.quantity+'"></label><label>Muestras<input type="number" min="0" max="999" step="1" required data-manual-field="sample_quantity" value="'+r.sample_quantity+'"></label></div><label>Nota / Cliente<input data-manual-field="customer_note" maxlength="500" value="'+esc(r.customer_note)+'" placeholder="Opcional"></label></article>').join('');
    updateManualSummary();
  }
  async function openManualOrder(){
    if(manualBusy)return;resetManualOrder();const cycle=state.selectedCycle;if(!cycle)return;
    const gen=manualGeneration;manualCycle=cycle.cycle_id;setLoading(true,'Cargando cuentas y perfumes…');
    try{
      const [users,perfumes]=await Promise.all([edgeFunction('admin-users',{action:'list'}),rpc('admin_get_catalog_perfumes')]);
      if(gen!==manualGeneration||state.selectedCycle?.cycle_id!==manualCycle)return;
      const active=(users?.data||[]).filter(u=>u.status==='active');
      manualCatalog=(Array.isArray(perfumes)?perfumes:[]).filter(p=>p.active&&p.availability_status==='available'&&p.code);
      const sel=mo('manualOrderUser');sel.replaceChildren(new Option('Selecciona una cuenta',''));
      for(const u of active.sort((a,b)=>String(a.alias||a.full_name).localeCompare(String(b.alias||b.full_name),'es'))){
        sel.add(new Option((u.alias||u.full_name||'Usuario')+(u.role==='admin'?' · Admin':'')+(u.alias&&u.full_name?' · '+u.full_name:''),u.id));
      }
      mo('manualOrderCycle').textContent=cycle.cycle_name||'Corte seleccionado';mo('manualOrderPanel').hidden=false;updateManualSummary();mo('manualOrderPanel').scrollIntoView({behavior:'smooth',block:'start'});
    }finally{setLoading(false);}
  }
  mo('manualOrderClose').addEventListener('click',()=>{if(!manualBusy)resetManualOrder()});
  mo('manualOrderUser').addEventListener('change',()=>{manualRequest=null;updateManualSummary()});
  mo('manualOrderSearch').addEventListener('input',renderManualResults);
  mo('manualOrderResults').addEventListener('click',e=>{
    if(manualBusy)return;const id=e.target.closest('[data-manual-add]')?.dataset.manualAdd;
    const p=manualCatalog.find(x=>x.id===id);if(!p||manualRows.length>=200)return;
    manualRequest=null;manualRows.push({perfume_id:p.id,name:p.name,designer:p.designer||'',unisex:String(p.category).toLowerCase()==='unisex',presentation:null,quantity:1,sample_quantity:0,customer_note:''});
    mo('manualOrderSearch').value='';renderManualResults();renderManualLines();
  });
  mo('manualOrderLines').addEventListener('input',e=>{
    if(manualBusy)return;const r=manualRows[Number(e.target.closest('[data-manual-index]')?.dataset.manualIndex)],field=e.target.dataset.manualField;if(!r||!field)return;
    manualRequest=null;r[field]=['quantity','sample_quantity'].includes(field)?e.target.valueAsNumber:e.target.value;updateManualSummary();
  });
  mo('manualOrderLines').addEventListener('click',e=>{
    if(manualBusy||!e.target.closest('[data-manual-remove]'))return;
    manualRequest=null;manualRows.splice(Number(e.target.closest('[data-manual-index]').dataset.manualIndex),1);renderManualLines();
  });
  mo('manualOrderForm').addEventListener('submit',async e=>{
    e.preventDefault();if(manualBusy||!manualCycle||state.selectedCycle?.cycle_id!==manualCycle||mo('manualOrderSubmit').disabled)return;
    const sel=mo('manualOrderUser'),user=sel.value,cycle=manualCycle;
    if(!window.confirm('¿Confirmar para '+sel.selectedOptions[0].textContent+' en '+mo('manualOrderCycle').textContent+'? Si ya hay un pedido confirmado, se agregarán estas líneas.'))return;
    manualRequest=manualRequest||crypto.randomUUID();manualBusy=true;updateManualSummary();mo('manualOrderError').textContent='';
    for(const el of mo('manualOrderForm').querySelectorAll('input,select,button'))el.disabled=true;
    setLoading(true,'Guardando pedido…');
    let saved=false;
    try{
      const result=await rpc('admin_add_order_items',{p_cycle_id:cycle,p_user_id:user,p_request_id:manualRequest,p_items:manualRows.map(({perfume_id,quantity,sample_quantity,presentation,customer_note})=>({perfume_id,quantity,sample_quantity,presentation,customer_note}))});
      saved=true;resetManualOrder();state.deliveryCycles=[];await refreshAfterOrderAdminAction('Pedido guardado correctamente.');
    }catch(error){if(saved){toast('Pedido guardado. Actualiza el corte para ver los cambios.',true);}else{mo('manualOrderError').textContent=friendlyNetworkError(error).message;}}
    finally{manualBusy=false;setLoading(false);for(const el of mo('manualOrderForm').querySelectorAll('input,select,button'))el.disabled=false;updateManualSummary();}
  });
  els.logoutBtn.addEventListener('click',resetManualOrder);

  els.cycleDownloadActions.addEventListener('click', event => {
    const btn = event.target.closest('[data-cycle-download]');
    if (!btn || !state.selectedCycle) return;
    if (btn.dataset.cycleDownload === 'manual-order') openManualOrder().catch(e => toast(friendlyNetworkError(e).message,true));
    if (btn.dataset.cycleDownload === 'labeling') openLabeling().catch(e => toast(e.message, true));
    if (btn.dataset.cycleDownload === 'xlsx') downloadEdge('generate-order-excel', { cycle_id: state.selectedCycle.cycle_id }, 'PRIVE-PEDIDO-PROVEEDOR.xlsx').catch(e => toast(e.message, true));
    if (btn.dataset.cycleDownload === 'pdf') downloadEdge('generate-order-pdf', { cycle_id: state.selectedCycle.cycle_id }, 'PRIVE-PEDIDO-PROVEEDOR.pdf').catch(e => toast(e.message, true));
  });



  function closeOrderRestoreModal() {
    if (!els.orderRestoreModal) return;
    els.orderRestoreModal.hidden = true;
    els.orderRestoreError.textContent = '';
    els.orderRestoreReasonInput.value = '';
    document.body.style.overflow = '';
  }

  async function openOrderRestoreModal() {
    if (!state.selectedOrder || !els.orderRestoreModal) return;

    const historyOrder = state.selectedHistoryOrder || state.history.find(order => order.order_id === state.selectedOrder) || null;
    els.orderRestoreError.textContent = '';
    els.orderRestoreCycleSelect.innerHTML = '<option value="">Cargando cortes…</option>';
    els.orderRestoreReasonInput.value = '';
    els.orderRestoreMeta.textContent = `${historyOrder?.folio || 'Pedido'} · ${historyOrder?.cycle_name || 'Sin corte'}`;
    els.orderRestoreModal.hidden = false;
    document.body.style.overflow = 'hidden';

    try {
      const cycles = await rpc('admin_get_order_restore_cycles', { p_order_id: state.selectedOrder });
      if (!Array.isArray(cycles) || !cycles.length) {
        els.orderRestoreCycleSelect.innerHTML = '<option value="">No hay cortes abiertos disponibles</option>';
        els.confirmOrderRestoreBtn.disabled = true;
        return;
      }

      els.confirmOrderRestoreBtn.disabled = false;
      els.orderRestoreCycleSelect.innerHTML = `
        <option value="">Selecciona el corte destino</option>
        ${cycles.map(cycle => `<option value="${esc(cycle.cycle_id)}">${esc(cycle.cycle_name || 'Corte')} · ${esc(formatDate(cycle.order_day))} · cierra ${esc(formatDateTime(cycle.cutoff_at))}</option>`).join('')}
      `;
    } catch (error) {
      els.orderRestoreError.textContent = friendlyNetworkError(error).message;
      els.confirmOrderRestoreBtn.disabled = true;
    }
  }

  async function restoreSelectedOrder() {
    if (!state.selectedOrder) return;
    const cycleId = els.orderRestoreCycleSelect.value;
    if (!cycleId) {
      els.orderRestoreError.textContent = 'Selecciona el corte donde se restaurará el pedido.';
      return;
    }

    const option = els.orderRestoreCycleSelect.selectedOptions?.[0];
    const destination = option?.textContent?.trim() || 'el corte seleccionado';
    const label = state.selectedHistoryOrder?.folio || 'este pedido';
    if (!window.confirm(`¿Restaurar ${label} en ${destination}?\n\nVolverá a aparecer como pedido confirmado y conservará el mismo folio, perfumes, muestras y notas.`)) return;

    els.confirmOrderRestoreBtn.disabled = true;
    setLoading(true, 'Restaurando pedido…');
    try {
      await rpc('admin_restore_order', {
        p_order_id: state.selectedOrder,
        p_cycle_id: cycleId,
        p_reason: els.orderRestoreReasonInput.value.trim() || null
      });
      closeOrderRestoreModal();
      state.history = [];
      state.cycles = [];
      state.selectedOrder = null;
      state.selectedOrderDetail = null;
      state.selectedHistoryOrder = null;
      showPanelSection('history');
      await loadHistory(true);
      toast('Pedido restaurado correctamente.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      els.orderRestoreError.textContent = friendlyNetworkError(error).message;
      toast(els.orderRestoreError.textContent, true);
    } finally {
      els.confirmOrderRestoreBtn.disabled = false;
      setLoading(false);
    }
  }

  function closeOrderMoveModal() {
    if (!els.orderMoveModal) return;
    els.orderMoveModal.hidden = true;
    els.orderMoveError.textContent = '';
    els.orderMoveReasonInput.value = '';
    document.body.style.overflow = '';
  }

  async function openOrderMoveModal() {
    if (!state.selectedOrder || !els.orderMoveModal) return;

    els.orderMoveError.textContent = '';
    els.orderMoveCycleSelect.innerHTML = '<option value="">Cargando cortes…</option>';
    els.orderMoveReasonInput.value = '';
    els.orderMoveMeta.textContent = `${state.selectedOrderDetail?.folio || 'Pedido'} · ${state.selectedOrderDetail?.cycle_name || 'Sin corte'}`;
    els.orderMoveModal.hidden = false;
    document.body.style.overflow = 'hidden';

    try {
      const cycles = await rpc('admin_get_order_move_cycles', { p_order_id: state.selectedOrder });
      if (!Array.isArray(cycles) || !cycles.length) {
        els.orderMoveCycleSelect.innerHTML = '<option value="">No hay otro corte disponible</option>';
        els.confirmOrderMoveBtn.disabled = true;
        return;
      }

      els.confirmOrderMoveBtn.disabled = false;
      els.orderMoveCycleSelect.innerHTML = `
        <option value="">Selecciona el corte destino</option>
        ${cycles.map(cycle => `<option value="${esc(cycle.cycle_id)}">${esc(cycle.cycle_name || 'Corte')} · ${esc(formatDate(cycle.order_day))} · ${new Date(cycle.cutoff_at).getTime()<Date.now()?'Cerrado':'Abierto'} · ${esc(formatDateTime(cycle.cutoff_at))}</option>`).join('')}
      `;
    } catch (error) {
      els.orderMoveError.textContent = friendlyNetworkError(error).message;
      els.confirmOrderMoveBtn.disabled = true;
    }
  }

  async function refreshAfterOrderAdminAction(message) {
    toast(message);
    state.history = [];
    state.cycles = [];
    state.deliveryCycles = [];
    state.selectedDeliveryCycle = null;
    state.selectedDeliveryRecipient = null;
    state.deliveryItems = [];
    state.deliverySelection.clear();
    els.deliveryWorkspace.hidden = true;
    resetLabeling();

    if (state.detailOrigin === 'history') {
      showPanelSection('history');
      await loadHistory(true);
    } else if (state.selectedCycle) {
      const refreshedCycles = await rpc('get_admin_cycles_dashboard');
      state.cycles = Array.isArray(refreshedCycles) ? refreshedCycles : [];
      renderOverview();
      const refreshedCycle = state.cycles.find(c => c.cycle_id === state.selectedCycle.cycle_id) || state.selectedCycle;
      state.selectedCycle = refreshedCycle;
      showPanelSection('orders');
      els.ordersCycleTitle.textContent = refreshedCycle.cycle_name || 'Pedidos';
      els.ordersCycleMeta.textContent = `${Number(refreshedCycle.confirmed_orders)||0} pedidos · ${Number(refreshedCycle.total_perfumes)||0} perfumes · ${Number(refreshedCycle.total_samples)||0} muestras`;
      renderCycleDownloadActions(refreshedCycle);
      const orders = await rpc('get_admin_cycle_orders', { p_cycle_id: refreshedCycle.cycle_id });
      renderOrders(orders);
    } else {
      showPanelSection('cycles');
      await loadCycles();
    }

    state.selectedOrder = null;
    state.selectedOrderDetail = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function moveSelectedOrder() {
    if (!state.selectedOrder) return;
    const cycleId = els.orderMoveCycleSelect.value;
    if (!cycleId) {
      els.orderMoveError.textContent = 'Selecciona el corte destino.';
      return;
    }

    const option = els.orderMoveCycleSelect.selectedOptions?.[0];
    const destination = option?.textContent?.trim() || 'el corte seleccionado';
    if (!window.confirm(`¿Mover este pedido a ${destination}?\n\nSe conservarán folio, perfumes, muestras y notas.`)) return;

    els.confirmOrderMoveBtn.disabled = true;
    setLoading(true, 'Moviendo pedido…');
    try {
      await rpc('admin_move_order', {
        p_order_id: state.selectedOrder,
        p_cycle_id: cycleId,
        p_reason: els.orderMoveReasonInput.value.trim() || null
      });
      closeOrderMoveModal();
      await refreshAfterOrderAdminAction('Pedido movido al nuevo corte.');
    } catch (error) {
      els.orderMoveError.textContent = friendlyNetworkError(error).message;
      toast(els.orderMoveError.textContent, true);
    } finally {
      els.confirmOrderMoveBtn.disabled = false;
      setLoading(false);
    }
  }

  async function cancelSelectedOrder() {
    if (!state.selectedOrder) return;

    const label = state.selectedOrderDetail?.folio || 'este pedido';
    const reason = window.prompt(
      `Motivo de cancelación de ${label} (opcional):`,
      ''
    );
    if (reason === null) return;

    const confirmed = window.confirm(
      `¿Cancelar ${label}?\n\nDesaparecerá de cortes, reportes operativos y pendientes de entrega. No se borrarán sus líneas ni su historial.`
    );
    if (!confirmed) return;

    setLoading(true, 'Cancelando pedido…');
    try {
      await rpc('admin_cancel_order', {
        p_order_id: state.selectedOrder,
        p_reason: reason.trim() || null
      });
      await refreshAfterOrderAdminAction('Pedido cancelado. El registro se conserva internamente.');
    } catch (error) {
      toast(friendlyNetworkError(error).message, true);
    } finally {
      setLoading(false);
    }
  }

  async function reopenSelectedOrder() {
    if (!state.selectedOrder) return;

    const reason = window.prompt(
      'Motivo de reapertura (opcional). Escribe una nota para el historial o déjalo vacío:',
      ''
    );

    if (reason === null) return;

    const confirmed = window.confirm(
      '¿Reabrir este pedido?\n\nEl revendedor volverá a poder editar cantidades, muestras y notas, y deberá confirmarlo nuevamente.'
    );

    if (!confirmed) return;

    setLoading(true, 'Reabriendo pedido…');

    try {
      await rpc('admin_reopen_order', {
        p_order_id: state.selectedOrder,
        p_reason: reason.trim() || null
      });

      toast('Pedido reabierto correctamente.');

      state.history = [];
      state.cycles = [];

      if (state.detailOrigin === 'history') {
        showPanelSection('history');
        await loadHistory(true);
      } else if (state.selectedCycle) {
        const refreshedCycles = await rpc('get_admin_cycles_dashboard');
        state.cycles = Array.isArray(refreshedCycles) ? refreshedCycles : [];
        renderOverview();

        const refreshedCycle =
          state.cycles.find(c => c.cycle_id === state.selectedCycle.cycle_id) ||
          state.selectedCycle;

        state.selectedCycle = refreshedCycle;
        showPanelSection('orders');
        els.ordersCycleTitle.textContent = refreshedCycle.cycle_name || 'Pedidos';
        els.ordersCycleMeta.textContent =
          `${Number(refreshedCycle.confirmed_orders)||0} pedidos · ` +
          `${Number(refreshedCycle.total_perfumes)||0} perfumes · ` +
          `${Number(refreshedCycle.total_samples)||0} muestras`;

        const orders = await rpc('get_admin_cycle_orders', {
          p_cycle_id: refreshedCycle.cycle_id
        });
        renderOrders(orders);
      } else {
        showPanelSection('cycles');
        await loadCycles();
      }

      state.selectedOrder = null;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast(friendlyNetworkError(error).message, true);
    } finally {
      setLoading(false);
    }
  }


  if (els.closeOrderMoveModal) els.closeOrderMoveModal.addEventListener('click', closeOrderMoveModal);
  if (els.orderMoveModal) els.orderMoveModal.querySelectorAll('[data-close-order-move-modal]').forEach(node => node.addEventListener('click', closeOrderMoveModal));
  if (els.orderMoveForm) els.orderMoveForm.addEventListener('submit', event => {
    event.preventDefault();
    moveSelectedOrder();
  });

  els.detailDownloadActions.addEventListener('click', event => {
    const actionBtn = event.target.closest('[data-detail-action]');
    if (actionBtn) {
      if (actionBtn.dataset.detailAction === 'reopen') reopenSelectedOrder();
      if (actionBtn.dataset.detailAction === 'move') openOrderMoveModal();
      if (actionBtn.dataset.detailAction === 'cancel') cancelSelectedOrder();
      if (actionBtn.dataset.detailAction === 'restore') openOrderRestoreModal();
      return;
    }

    const btn = event.target.closest('[data-detail-download]');
    if (!btn || !state.selectedOrder) return;
    if (btn.dataset.detailDownload === 'xlsx') downloadEdge('generate-user-order-excel', { order_id: state.selectedOrder }, 'PRIVE-PEDIDO-INDIVIDUAL.xlsx').catch(e => toast(e.message, true));
    if (btn.dataset.detailDownload === 'pdf') downloadEdge('generate-user-order-pdf', { order_id: state.selectedOrder }, 'PRIVE-PEDIDO-INDIVIDUAL.pdf').catch(e => toast(e.message, true));
  });

  els.backToCycles.addEventListener('click', () => {
    showPanelSection('cycles');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  els.backToOrders.addEventListener('click', () => {
    showPanelSection(state.detailOrigin === 'history' ? 'history' : 'orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });


  if (els.newExtraCycleBtn) els.newExtraCycleBtn.addEventListener('click', openExtraCycleModal);
  if (els.closeExtraCycleModal) els.closeExtraCycleModal.addEventListener('click', closeExtraCycleModal);
  if (els.extraCycleModal) els.extraCycleModal.querySelectorAll('[data-close-extra-cycle-modal]').forEach(node => node.addEventListener('click', closeExtraCycleModal));
  if (els.extraCycleForm) els.extraCycleForm.addEventListener('submit', event => { event.preventDefault(); createExtraCycle(); });

  async function enterAdminApp() {
    const requested = new URLSearchParams(window.location.search).get('apartado');
    if (!requested) { window.location.replace('../portal/'); return; }
    const allowed = new Set(['panel','cycles','deliveries','account','catalog','users','analytics','history']);
    const view = allowed.has(requested) ? requested : 'panel';
    showView('app');
    showPanelSection(view === 'panel' ? 'home' : view);
    await loadCycles();
    if (view === 'panel') loadAppHighlights();
    else if (view === 'account') loadAccountMonth();
    else if (view !== 'cycles') {
      document.querySelector('[data-panel-view="' + view + '"]').click();
    }
  }

  async function init() {
    // El panel administrativo comparte la misma sesión del Portal PRIVÉ.
    // No existe un segundo inicio de sesión.
    state.config = { ...DEFAULT_CONFIG };
    saveStored(CONFIG_KEY, state.config);
    state.session = readStored(SESSION_KEY);

    if (!state.session || !await ensureSession()) {
      window.location.replace('../portal/');
      return;
    }

    try {
      await verifyAdminProfile();
      els.sessionBadge.textContent = state.session.user?.email || 'Admin';
      await enterAdminApp();
    } catch (error) {
      const friendly = friendlyNetworkError(error);
      // Si la cuenta no es admin, vuelve al portal con la misma sesión.
      if (/administrativo|admin|acceso/i.test(friendly.message)) {
        window.location.replace('../portal/');
        return;
      }
      toast(friendly.message, true);
      window.location.replace('../portal/');
    }
  }

  init();

  if (els.orderRestoreForm) {
    els.orderRestoreForm.addEventListener('submit', event => {
      event.preventDefault();
      restoreSelectedOrder();
    });
  }
  if (els.closeOrderRestoreModal) els.closeOrderRestoreModal.addEventListener('click', closeOrderRestoreModal);
  document.querySelectorAll('[data-close-order-restore-modal]').forEach(el => el.addEventListener('click', closeOrderRestoreModal));

})();
