(() => {
  'use strict';

  const SUPABASE_URL = 'https://uqjrotqqquorsagwiara.supabase.co';
  const PUBLISHABLE_KEY = 'sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP';
  const SESSION_KEY = 'prive-portal-session-v1';
  const PAGE_SIZE = 48;
  const DISCOUNT_GOAL = 15;

  const state = {
    session: null,
    profile: null,
    perfumes: [],
    filtered: [],
    category: 'all',
    search: '',
    codeMatchIds: [],
    codeLookupQuery: '',
    codeLookupPending: false,
    visibleCount: PAGE_SIZE,
    order: null,
    orderItems: [],
    editorMode: 'add',
    selectedPerfume: null,
    editingItem: null,
    history: [],
    historyDetailOrderId: null,
    lastConfirmedOrderId: null,
    s35: { hasFayuca: false, summary: null, requests: {}, enabled: false, destinations: new Map(), orderId: null }
  };

  const $ = selector => document.querySelector(selector);
  const els = {
    loginView: $('#loginView'), appView: $('#appView'), loginForm: $('#loginForm'), emailInput: $('#emailInput'),
    passwordInput: $('#passwordInput'), loginBtn: $('#loginBtn'), loginError: $('#loginError'), sessionActions: $('#sessionActions'),
    sessionBadge: $('#sessionBadge'), adminPanelLink: $('#adminPanelLink'), logoutBtn: $('#logoutBtn'), welcomeTitle: $('#welcomeTitle'), welcomeMeta: $('#welcomeMeta'),
    accountStatus: $('#accountStatus'), searchInput: $('#searchInput'), categoryFilters: $('#categoryFilters'), catalogCount: $('#catalogCount'),
    catalogGrid: $('#catalogGrid'), emptyState: $('#emptyState'), loadMoreBtn: $('#loadMoreBtn'), refreshBtn: $('#refreshBtn'),
    loadingLayer: $('#loadingLayer'), toast: $('#toast'),
    orderStateBadge: $('#orderStateBadge'), orderCycleLabel: $('#orderCycleLabel'), orderCutoffLabel: $('#orderCutoffLabel'),
    discountMessage: $('#discountMessage'), discountCounter: $('#discountCounter'), discountProgress: $('#discountProgress'),
    floatingOrderBtn: $('#floatingOrderBtn'), floatingOrderState: $('#floatingOrderState'), floatingPerfumes: $('#floatingPerfumes'), floatingSamples: $('#floatingSamples'),
    cartBackdrop: $('#cartBackdrop'), cartSheet: $('#cartSheet'), closeCartBtn: $('#closeCartBtn'), cartStateBadge: $('#cartStateBadge'), cartCycleText: $('#cartCycleText'),
    cartDiscountMessage: $('#cartDiscountMessage'), cartDiscountCounter: $('#cartDiscountCounter'), cartDiscountProgress: $('#cartDiscountProgress'), cartItems: $('#cartItems'), cartEmpty: $('#cartEmpty'),
    cartPerfumeTotal: $('#cartPerfumeTotal'), cartSampleTotal: $('#cartSampleTotal'), closedOrderMessage: $('#closedOrderMessage'), confirmOrderBtn: $('#confirmOrderBtn'),
    editorModal: $('#editorModal'), closeEditorBtn: $('#closeEditorBtn'), editorImage: $('#editorImage'), editorImageFallback: $('#editorImageFallback'), editorDesigner: $('#editorDesigner'),
    editorTitle: $('#editorTitle'), editorPerfume: $('#editorPerfume'), itemEditorForm: $('#itemEditorForm'), itemQuantity: $('#itemQuantity'), itemSamples: $('#itemSamples'), itemNote: $('#itemNote'), saveItemBtn: $('#saveItemBtn'),
    presentationField: $('#presentationField'), presentationCaballero: $('#presentationCaballero'), presentationDama: $('#presentationDama'),
    confirmModal: $('#confirmModal'), confirmPerfumes: $('#confirmPerfumes'), confirmSamples: $('#confirmSamples'), confirmAcknowledge: $('#confirmAcknowledge'), cancelConfirmBtn: $('#cancelConfirmBtn'), finalConfirmBtn: $('#finalConfirmBtn'),
    confirmDiscountNotice: $('#confirmDiscountNotice'),
    historyBtn: $('#historyBtn'), historyBackdrop: $('#historyBackdrop'), historySheet: $('#historySheet'), closeHistoryBtn: $('#closeHistoryBtn'), historyList: $('#historyList'), historyEmpty: $('#historyEmpty'),
    historyDetailModal: $('#historyDetailModal'), closeHistoryDetailBtn: $('#closeHistoryDetailBtn'), historyDetailTitle: $('#historyDetailTitle'), historyDetailMeta: $('#historyDetailMeta'),
    historyDetailSummary: $('#historyDetailSummary'), historyDetailItems: $('#historyDetailItems'), historyDetailExcelBtn: $('#historyDetailExcelBtn'), historyDetailPdfBtn: $('#historyDetailPdfBtn'),
    closedOrderExcelBtn: $('#closedOrderExcelBtn'), closedOrderPdfBtn: $('#closedOrderPdfBtn'),
    successModal: $('#successModal'), successFolio: $('#successFolio'), successDiscountNotice: $('#successDiscountNotice'), successExcelBtn: $('#successExcelBtn'), successPdfBtn: $('#successPdfBtn'), successCloseBtn: $('#successCloseBtn')
  };

  const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[char]));
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const saveSession = session => localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  const clearSession = () => localStorage.removeItem(SESSION_KEY);
  const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };

  function setLoading(on, text = 'Procesando…') {
    els.loadingLayer.hidden = !on;
    els.loadingLayer.querySelector('span').textContent = text;
  }

  function toast(message, isError = false) {
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', isError);
    els.toast.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { els.toast.hidden = true; }, 3600);
  }

  function headers(token = state.session?.access_token) {
    return { apikey: PUBLISHABLE_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  async function api(path, options = {}) {
    return fetch(`${SUPABASE_URL}${path}`, {
      ...options,
      headers: {
        ...headers(options.token),
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {})
    });
  }

  async function parseError(response) {
    let data = null;
    try { data = await response.json(); } catch { try { data = await response.text(); } catch {} }
    const message = data?.msg || data?.message || data?.error_description || data?.error || data?.hint || (typeof data === 'string' ? data : '') || `Error ${response.status}`;
    return new Error(message);
  }

  async function refreshSession() {
    if (!state.session?.refresh_token) return false;
    const response = await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: state.session.refresh_token } });
    if (!response.ok) return false;
    state.session = await response.json();
    saveSession(state.session);
    return true;
  }

  async function authedRequest(path, options = {}, retry = true) {
    let response = await api(path, { ...options, token: state.session?.access_token });
    if (response.status === 401 && retry && await refreshSession()) response = await api(path, { ...options, token: state.session?.access_token });
    return response;
  }

  async function rpc(name, body = {}) {
    const response = await authedRequest(`/rest/v1/rpc/${name}`, { method: 'POST', body });
    if (!response.ok) throw await parseError(response);
    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }


  async function downloadEdge(functionName, body, fallbackName) {
    if (!state.session?.access_token) throw new Error('Tu sesión no está disponible.');
    const response = await authedRequest(`/functions/v1/${functionName}`, {
      method: 'POST',
      body
    });
    if (!response.ok) throw await parseError(response);
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: 'America/Mexico_City',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    }).format(date);
  }

  function presentationLabel(value) {
    if (value === 'dama') return 'Dama';
    if (value === 'caballero') return 'Caballero';
    return '';
  }

  function displayRole(role) {
    if (role === 'distributor') return 'Distribuidor';
    if (role === 'admin') return 'Administrador';
    return role || 'Usuario';
  }

  function displayName() {
    return state.profile?.alias || state.profile?.full_name || state.session?.user?.email || 'Usuario PRIVÉ';
  }

  function resolveImageUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;

    // Las rutas guardadas en Supabase son canónicas, por ejemplo:
    // IMAGES/Caballero/CP02446.avif
    // El portal vive en /portal/, por lo que ../ mantiene la ruta correcta
    // tanto en Live Server, GitHub Pages como en perfumeriaprive.com.
    return new URL(`../${raw.replace(/^\/+/, '')}`, window.location.href).href;
  }

  function formatCutoff(value) {
    if (!value) return '';
    try {
      return new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
    } catch { return ''; }
  }

  function totalsFromItems() {
    return state.orderItems.reduce((acc, item) => {
      acc.perfumes += Number(item.quantity || 0);
      acc.samples += Number(item.sample_quantity || 0);
      return acc;
    }, { perfumes: 0, samples: 0 });
  }


  function orderIsEditable(order = state.order) {
    const dbStatus = String(order?.db_status || '').toLowerCase();
    if (dbStatus) return dbStatus === 'draft' || dbStatus === 'reopened';
    return order?.editable === true;
  }

  function normalizedOrderStatus(order = state.order) {
    const dbStatus = String(order?.db_status || '').toLowerCase();
    if (dbStatus === 'confirmed') return 'Pedido cerrado';
    if (dbStatus === 'reopened') return 'Pedido reabierto';
    if (dbStatus === 'draft') return 'Pedido abierto';
    return order?.ui_status || (orderIsEditable(order) ? 'Pedido abierto' : 'Pedido cerrado');
  }

  function orderStatusClass() {
    const label = normalizedOrderStatus();
    if (label === 'Pedido cerrado') return 'is-closed';
    if (label === 'Pedido reabierto') return 'is-reopened';
    return 'is-open';
  }

  function applyStateBadge(el) {
    el.classList.remove('is-open', 'is-closed', 'is-reopened');
    el.classList.add(orderStatusClass());
    el.textContent = normalizedOrderStatus();
  }

  function progressCopy(total) {
    const remaining = Math.max(0, DISCOUNT_GOAL - total);
    if (total >= DISCOUNT_GOAL) {
      return {
        message: '¡Meta completada! Has alcanzado el pedido mínimo para descuento adicional. Consulta con tu vendedor.',
        counter: `${total} / ${DISCOUNT_GOAL}`,
        percent: 100,
        complete: true
      };
    }
    return {
      message: total === 0 ? `Te faltan ${DISCOUNT_GOAL} perfumes para acceder al descuento adicional.` : `Llevas ${total} perfumes. Te faltan ${remaining} para acceder al descuento adicional.`,
      counter: `${total} / ${DISCOUNT_GOAL}`,
      percent: Math.min(100, (total / DISCOUNT_GOAL) * 100),
      complete: false
    };
  }

  async function loadProfile() {
    const userId = state.session?.user?.id;
    if (!userId) throw new Error('No se pudo identificar la cuenta.');
    const response = await authedRequest(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,full_name,alias,role,status`);
    if (!response.ok) throw await parseError(response);
    const rows = await response.json();
    const profile = rows?.[0];
    if (!profile) throw new Error('Tu cuenta todavía no tiene un perfil operativo en PRIVÉ.');
    if (profile.status !== 'active') throw new Error('Tu cuenta no está activa. Comunícate con PRIVÉ para revisar tu acceso.');
    if (!['distributor', 'admin'].includes(profile.role)) throw new Error('Esta cuenta no tiene acceso al portal de pedidos.');
    state.profile = profile;
  }

  async function loadPerfumes({ quiet = false } = {}) {
    if (!quiet) setLoading(true, 'Cargando catálogo…');
    try {
      let rows = [];
      if (state.profile?.role === 'admin') {
        // Solo una cuenta Administrador recibe la clave real para poder mostrarla.
        const adminRows = await rpc('admin_get_catalog_perfumes');
        rows = (Array.isArray(adminRows) ? adminRows : []).filter(item => item.active !== false);
      } else {
        // Distribuidores reciben únicamente campos públicos/operativos, nunca la clave.
        const response = await authedRequest('/rest/v1/perfumes?active=eq.true&select=id,name,designer,category,image_url,availability_status,profile_status&order=designer.asc,name.asc');
        if (!response.ok) throw await parseError(response);
        rows = await response.json();
      }
      state.perfumes = (Array.isArray(rows) ? rows : []).sort((a, b) => {
        const byDesigner = String(a.designer || '').localeCompare(String(b.designer || ''), 'es', { sensitivity: 'base' });
        if (byDesigner !== 0) return byDesigner;
        return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base', numeric: true });
      });
      state.visibleCount = PAGE_SIZE;
      applyFilters();
      if (state.perfumes.length === 0) toast('No se encontraron perfumes activos.', true);
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  async function loadOrder({ quiet = false } = {}) {
    if (!quiet) setLoading(true, 'Cargando tu pedido…');
    try {
      const orderRows = await rpc('get_portal_current_order');
      state.order = Array.isArray(orderRows) ? orderRows[0] : orderRows;
      if (!state.order?.order_id) throw new Error('No fue posible preparar tu pedido.');

      if (state.order.db_status === 'confirmed') {
        const confirmedRows = await rpc('get_confirmed_order_report', { p_order_id: state.order.order_id });
        state.orderItems = (Array.isArray(confirmedRows) ? confirmedRows : []).map(row => ({
          item_id: row.item_id,
          perfume_id: row.perfume_id,
          perfume_name: row.perfume_name,
          perfume_code: row.perfume_code,
          designer: row.designer,
          category: row.category,
          image_url: row.image_url,
          quantity: row.quantity,
          sample_quantity: row.sample_quantity,
          customer_note: row.customer_note,
          presentation: row.presentation
        }));
      } else {
        const itemRows = await rpc('get_portal_order_items', { p_order_id: state.order.order_id });
        state.orderItems = Array.isArray(itemRows) ? itemRows : [];
      }

      await s35LoadOrderDestinations();
      renderOrderUI();
      renderCatalog();
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  function searchTokens(value) {
    return norm(value).split(/\s+/).filter(Boolean);
  }

  function normalizedPerfumeCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function publicCodeQuery(value) {
    const compact = normalizedPerfumeCode(value);
    if (/^(?:CP|DP|UP)\d{4,7}$/.test(compact)) return compact;
    if (/^\d{4,7}$/.test(compact)) return compact;
    return '';
  }

  let codeLookupSerial = 0;
  async function resolveCodeSearch(value) {
    const code = publicCodeQuery(value);
    const serial = ++codeLookupSerial;
    if (!code) {
      state.codeLookupPending = false;
      state.codeLookupQuery = '';
      state.codeMatchIds = [];
      return;
    }

    state.codeLookupPending = true;
    state.codeLookupQuery = code;
    state.codeMatchIds = [];
    applyFilters();
    try {
      // Esta RPC devuelve únicamente IDs; jamás devuelve la clave consultada.
      const rows = await rpc('get_public_perfume_id_by_code', { p_code: code });
      if (serial !== codeLookupSerial || publicCodeQuery(state.search) !== code) return;
      state.codeMatchIds = [...new Set((Array.isArray(rows) ? rows : []).map(row => row?.perfume_id).filter(Boolean))];
    } catch (error) {
      if (serial === codeLookupSerial) state.codeMatchIds = [];
      console.warn('PRIVÉ: no se pudo resolver la búsqueda por clave en el portal.', error);
    } finally {
      if (serial === codeLookupSerial) {
        state.codeLookupPending = false;
        applyFilters();
      }
    }
  }

  function perfumeSearchScore(item, tokens) {
    if (!tokens.length) return 0;
    const name = norm(item.name);
    const designer = norm(item.designer);
    const haystack = `${designer} ${name}`;
    if (!tokens.every(token => haystack.includes(token))) return -1;
    let score = 0;
    for (const token of tokens) {
      if (name === token || designer === token) score += 12;
      else if (name.startsWith(token) || designer.startsWith(token)) score += 8;
      else if (name.includes(token)) score += 5;
      else score += 4;
    }
    return score;
  }

  function applyFilters() {
    const tokens = searchTokens(state.search);
    const codeQuery = publicCodeQuery(state.search);
    state.filtered = state.perfumes
      .filter(item => {
        const categoryOk = state.category === 'all' || item.category === state.category;
        if (!categoryOk) return false;
        if (codeQuery) return !state.codeLookupPending && state.codeMatchIds.includes(item.id);
        return perfumeSearchScore(item, tokens) >= 0;
      })
      .sort((a, b) => {
        if (tokens.length && !codeQuery) {
          const diff = perfumeSearchScore(b, tokens) - perfumeSearchScore(a, tokens);
          if (diff) return diff;
        }
        return String(a.designer || '').localeCompare(String(b.designer || ''), 'es') || String(a.name || '').localeCompare(String(b.name || ''), 'es');
      });
    renderCatalog();
  }

  function renderCatalog() {
    const total = state.filtered.length;
    const visible = state.filtered.slice(0, state.visibleCount);
    const editable = orderIsEditable();
    if (state.profile?.role === 'admin') {
      const catalogPage = Boolean(state.adminCatalogPage || state.search.trim() || state.category !== 'all');
      $('#adminHomeDiscovery').hidden = catalogPage;
      $('#s30Categories').hidden = catalogPage;
      $('#s30CatalogResults').hidden = !catalogPage;
      if (!els.appView.hidden) setAdminCartTab(false);
      const title=$('#adminCatalogTitle');title.textContent=state.search.trim()?'Resultados':state.category;title.hidden=!state.search.trim()&&state.category==='all';
    } else if(state.profile?.role==='distributor') s31RenderBrowse();
    els.catalogCount.textContent = state.codeLookupPending ? 'Buscando clave…' : `${total} ${total === 1 ? 'perfume' : 'perfumes'}`;
    els.emptyState.hidden = total !== 0 || state.codeLookupPending;
    els.loadMoreBtn.hidden = state.visibleCount >= total;

    els.catalogGrid.innerHTML = visible.map(item => {
      const image = resolveImageUrl(item.image_url);
      const outOfStock = item.availability_status === 'out_of_stock';
      const canAdd = editable && !outOfStock;
      const adminCode = state.profile?.role === 'admin' && item.code
        ? `<p class="perfume-admin-code">Clave: <strong>${esc(item.code)}</strong></p>`
        : '';
      if (state.profile?.role === 'admin' || state.profile?.role === 'distributor') {
        const tone = item.category === 'Dama' ? 'rose' : item.category === 'Unisex' ? 'olive' : 'amber';
        return `<article class="perfume-card p29-perfume-card p29-tone-${tone} ${outOfStock ? 'is-out-of-stock' : ''}">
          <div class="perfume-image-wrap p29-product-stage">
            ${image ? `<img class="perfume-image" alt="${esc(item.name)}" loading="lazy" decoding="async">` : '<img class="perfume-image is-missing" alt="">'}
            <span class="image-fallback">PRIVÉ</span>
          </div>
          <div class="p29-product-info">
            <div class="p29-product-name"><h2>${esc(item.name || '')}</h2><small>${esc(item.designer || '')}</small><span class="p29-product-category">${esc(item.category || '')}</span>${adminCode}</div>
            <button class="add-order-btn p29-add" type="button" data-perfume-id="${esc(item.id)}" aria-label="Agregar ${esc(item.name || 'perfume')}" ${canAdd ? '' : 'disabled'}>${canAdd ? '+' : (outOfStock ? 'Agotado' : 'Cerrado')}</button>
          </div>
        </article>`;
      }
      return `
        <article class="perfume-card ${outOfStock ? 'is-out-of-stock' : ''}">
          <div class="perfume-image-wrap">
            ${image ? `<img class="perfume-image" alt="${esc(item.name)}" loading="lazy" decoding="async">` : `<img class="perfume-image is-missing" alt="">`}
            <span class="image-fallback">PRIVÉ</span>
          </div>
          <div class="perfume-copy">
            <span class="perfume-category">${esc(item.category || '')}</span>
            <h2>${esc(item.name || '')}</h2>
            <p class="perfume-designer">${esc(item.designer || '')}</p>
            ${adminCode}
            ${outOfStock ? '<p class="stock-notice">Agotado temporalmente · Pronto estará disponible</p>' : ''}
            <button class="add-order-btn" type="button" data-perfume-id="${esc(item.id)}" ${canAdd ? '' : 'disabled'}>${outOfStock ? 'Agotado temporalmente' : (editable ? 'Agregar al pedido' : 'Pedido cerrado')}</button>
          </div>
        </article>`;
    }).join('');
    [...els.catalogGrid.querySelectorAll('.perfume-card')].forEach((card, index) => {
      if (visible[index]?.image_url) window.PriveImages.bind(card.querySelector('.perfume-image'), visible[index].image_url, img => img.classList.add('is-missing'));
    });
  }

  function renderOrderUI() {
    if (!state.order) return;
    const totals = totalsFromItems();
    const progress = progressCopy(totals.perfumes);
    const cutoff = formatCutoff(state.order.cutoff_at);
    const cycle = state.order.cycle_name || 'Próximo corte PRIVÉ';
    const extraordinary = state.order.cycle_type === 'extraordinary';
    const cycleReason = String(state.order.cycle_reason || '').trim();
    const editable = orderIsEditable();

    applyStateBadge(els.orderStateBadge);
    applyStateBadge(els.cartStateBadge);
    els.orderCycleLabel.textContent = extraordinary ? `${cycle} · EXTRAORDINARIO` : cycle;
    const uiStatus = normalizedOrderStatus();
    els.orderCutoffLabel.textContent = uiStatus === 'Pedido cerrado'
      ? `Pedido enviado${state.order.folio ? ` · ${state.order.folio}` : ''}. Solo PRIVÉ puede reabrirlo antes del cierre del corte.`
      : `${cutoff ? `Corte: ${cutoff}. ` : ''}${extraordinary && cycleReason ? `Motivo: ${cycleReason}. ` : ''}Tus cambios se guardan automáticamente.`;

    els.discountMessage.textContent = progress.message;
    els.discountCounter.textContent = progress.counter;
    els.discountProgress.style.width = `${progress.percent}%`;
    els.discountProgress.classList.toggle('is-complete', progress.complete);

    els.floatingOrderBtn.hidden = false;
    els.floatingOrderState.textContent = uiStatus;
    els.floatingPerfumes.textContent = totals.perfumes;
    els.floatingSamples.textContent = totals.samples;
    if (state.profile?.role === 'admin' || state.profile?.role === 'distributor') {
      document.querySelectorAll('#adminNewRail .s30-new-card').forEach(updateS30NewAction);
      const count = $('#adminOrderCount');
      count.textContent = totals.perfumes + totals.samples;
      count.hidden = !(totals.perfumes + totals.samples);
      $('#adminOrderCart').setAttribute('aria-label', 'Mi pedido: ' + totals.perfumes + ' perfumes y ' + totals.samples + ' muestras');
    }

    els.cartCycleText.textContent = `${extraordinary ? `${cycle} · EXTRAORDINARIO` : cycle}${cutoff ? ` · Corte ${cutoff}` : ''}${extraordinary && cycleReason ? ` · ${cycleReason}` : ''}`;
    els.cartDiscountMessage.textContent = progress.message;
    els.cartDiscountCounter.textContent = progress.counter;
    els.cartDiscountProgress.style.width = `${progress.percent}%`;
    els.cartDiscountProgress.classList.toggle('is-complete', progress.complete);
    els.cartPerfumeTotal.textContent = totals.perfumes;
    els.cartSampleTotal.textContent = totals.samples;
    els.cartEmpty.hidden = state.orderItems.length !== 0;
    els.closedOrderMessage.hidden = editable;
    els.confirmOrderBtn.hidden = !editable;
    els.confirmOrderBtn.disabled = !editable || state.orderItems.length === 0;
    els.confirmOrderBtn.textContent = uiStatus === 'Pedido reabierto' ? 'Revisar y volver a confirmar' : 'Revisar y confirmar pedido';

    renderCartItems();
    if(state.profile?.role==='distributor')s31RenderAccount();
  }


  // S35 · integración progresiva. Deshabilitada automáticamente si la BD
  // no tiene las tablas/RPC S35 o si este distribuidor no posee Fayuca.
  async function s35LoadOrderDestinations() {
    state.s35.enabled = false;
    state.s35.destinations = new Map();
    state.s35.orderId = null;
    if (state.profile?.role !== 'distributor') return;
    try {
      const response = await authedRequest(
        '/rest/v1/s35_fayucas?select=id,enabled&distributor_id=eq.' +
        encodeURIComponent(state.profile.id) + '&limit=1'
      );
      if (!response.ok) return; // Sin migración: funciona el carrito tradicional.
      const fayucas = await response.json();
      if (!Array.isArray(fayucas) || fayucas.length !== 1) return;
      s35ShowFayucaMenu(true); // Suspendida también puede consultar su adeudo.
      if (!fayucas[0].enabled || !state.order?.order_id) return;
      const rows = await rpc('s35_my_order_destinations', { p_order_id: state.order.order_id });
      if (!Array.isArray(rows)) return;
      state.s35.destinations = new Map(rows.map(row => [row.order_item_id, row.destination]));
      state.s35.enabled = true;
      state.s35.orderId = state.order.order_id;
    } catch (error) {
      console.warn('S35: opciones de Fayuca no disponibles; pedido normal preservado.', error);
    }
  }

  // S35 · "Mi Fayuca": existencias, apartados y ventas del distribuidor.
  const s35Money = value => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', trailingZeroDisplay: 'stripIfInteger' }).format(Number(value || 0));
  const s35Pieces = n => `${n} ${Number(n) === 1 ? 'pieza' : 'piezas'}`;
  function s35ShowFayucaMenu(visible) {
    state.s35.hasFayuca = visible;
    for (const id of ['s35AccountFayuca', 's35MenuFayuca']) $('#' + id).hidden = !visible;
  }
  async function s35LoadFayuca(done = '') {
    const profileId = state.profile?.id;
    const status = $('#s35FayucaStatus');
    status.textContent = 'Cargando tu Fayuca…'; status.classList.remove('is-error');
    try {
      const summary = await rpc('s35_my_fayuca_summary');
      if (state.profile?.id !== profileId) return;
      if (!summary) throw new Error('Tu cuenta no tiene una Fayuca asignada.');
      state.s35.summary = summary;
      state.s35.requests = {}; // Lo que se ve ya incluye cualquier operación sin respuesta.
      s35RenderFayuca();
      status.textContent = done || (summary.enabled ? 'Datos actualizados.' : 'Tu Fayuca está suspendida: puedes consultar tu información, pero no vender ni apartar.');
    } catch (error) {
      if (state.profile?.id !== profileId) return;
      status.classList.add('is-error');
      status.textContent = `${done ? done + ' ' : ''}No se pudo cargar tu Fayuca: ${error.message}`;
      if (!state.s35.summary) $('#s35FayucaBody').innerHTML='';
    }
  }
  function s35Row(row, action, verb) {
    const available = Number(row.available);
    return `<form class="s35-row" data-s35-action="${action}" data-s35-perfume="${esc(row.perfume_id)}">
      <div><strong>${esc(row.name)}</strong><small>${esc(row.designer || '')}</small><small>${s35Pieces(available)}</small></div>
      <input type="number" inputmode="numeric" min="1" max="${Math.min(available, 999)}" step="1" value="1" required aria-label="Piezas de ${esc(row.name)}">
      <button type="submit" aria-label="${verb} ${esc(row.name)}">${verb}</button></form>`;
  }
  function s35RenderCentral() {
    const s = state.s35.summary, words = searchTokens($('#s35CentralSearch').value);
    const list = s.central.filter(row => words.every(word => norm(`${row.name} ${row.designer || ''}`).includes(word)));
    $('#s35CentralList').innerHTML = list.slice(0, 20).map(row => s35Row(row, 'reserve', 'Apartar')).join('')
      + (list.length > 20 ? `<p>Hay ${list.length - 20} más. Escribe el nombre para encontrarlos.</p>` : '')
      || `<p>${s.central.length ? 'Sin coincidencias.' : 'No hay piezas disponibles en este momento.'}</p>`;
  }
  function s35RenderFayuca() {
    const s = state.s35.summary, consignment = s.mode === 'consignment';
    const search = $('#s35CentralSearch')?.value || '';
    const total = s.stock.reduce((sum, row) => sum + Number(row.available), 0);
    const kinds = { fayuca_receipt: 'Recibiste', fayuca_sale: 'Vendiste', sale_reversal: 'Venta anulada', fayuca_return: 'Devolviste', receipt_reversal: 'Entrega corregida', inventory_correction: 'Corrección', payment: 'Abono' };
    const date = value => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
    $('#s35FayucaName').textContent = s.name;
    $('#s35FayucaBody').innerHTML = `
      <div class="s31-account-card"><h2>${consignment ? 'Consignación' : 'Inventario propio'}</h2>
        <div class="s31-metrics"><div><strong>${total}${s.capacity ? '/' + Number(s.capacity) : ''}</strong><span>Piezas</span></div><div><strong>${Number(s.sold)}</strong><span>Vendidas</span></div>
        <div>${consignment ? `<strong class="s35-money">${s35Money(s.debt)}</strong><span>Adeudo</span>` : `<strong>${s.reservations.reduce((sum, r) => sum + Number(r.pending), 0)}</strong><span>Apartadas</span>`}</div></div>
        ${consignment ? `<p>Vendido ${s35Money(s.charged)} · Abonado ${s35Money(s.paid)}</p>` : ''}</div>
      <div class="s31-account-card"><h2>Mis existencias</h2>${s.enabled && s.stock.length ? `<p>${consignment ? 'Registra cada venta cuando ocurra. Suma $250 por pieza a tu adeudo.' : 'Registra cada venta para mantener tus existencias al día.'} Si registras una por error, pide a PRIVÉ que la anule.</p>` : ''}
        ${s.stock.map(row => s.enabled ? s35Row(row, 'sale', 'Vender') : `<div class="s35-row"><div><strong>${esc(row.name)}</strong><small>${esc(row.designer || '')}</small></div><span>${s35Pieces(row.available)}</span></div>`).join('') || '<p>Aún no tienes piezas en tu Fayuca.</p>'}</div>
      <div class="s31-account-card"><h2>Mis apartados</h2>${s.reservations.map(r => `<div class="s35-row"><div><strong>${esc(r.name)}</strong><small>${esc(r.designer || '')}</small><small>${s35Pieces(r.pending)} por recibir</small></div><button type="button" data-s35-release="${esc(r.id)}" aria-label="Liberar ${esc(r.name)}">Liberar</button></div>`).join('') || '<p>No tienes piezas apartadas.</p>'}</div>
      ${s.enabled ? `<div class="s31-account-card"><h2>Disponible en almacén PRIVÉ</h2><p>Apartar reserva las piezas para tu próxima entrega.${consignment ? ' No genera adeudo.' : ''}</p>
        <input id="s35CentralSearch" type="search" autocomplete="off" placeholder="Buscar perfume o diseñador" aria-label="Buscar en almacén"><div id="s35CentralList"></div></div>` : ''}
      <div class="s31-account-card"><h2>Movimientos recientes</h2>${s.recent.map(m => `<div class="s35-row"><div><strong>${kinds[m.kind] || 'Movimiento'}${m.name ? ' · ' + esc(m.name) : ''}</strong><small>${esc(date(m.created_at))}</small></div><span>${m.kind === 'payment' ? s35Money(m.amount) : s35Pieces(Math.abs(m.quantity)) + (Number(m.amount) ? ' · ' + s35Money(m.amount) : '')}</span></div>`).join('') || '<p>Aún no hay movimientos.</p>'}</div>`;
    if (s.enabled) { $('#s35CentralSearch').value = search; s35RenderCentral(); }
  }
  async function s35Operate(same, button, work, done) {
    if (button.disabled) return;
    // Si se pierde la respuesta, reintentar usa la misma clave: no se registra dos veces.
    const key = state.s35.requests[same] ||= crypto.randomUUID();
    const status = $('#s35FayucaStatus');
    button.disabled = true;
    try {
      await work(key);
    } catch (error) {
      const lost = error instanceof TypeError;
      if (!lost) delete state.s35.requests[same];
      status.classList.add('is-error');
      status.textContent = lost ? 'Sin respuesta del servidor. Inténtalo de nuevo: no se registrará dos veces.' : error.message;
      toast(status.textContent, true); button.disabled = false; return;
    }
    toast(done); await s35LoadFayuca(done); button.disabled = false;
  }
  function s35SubmitOperation(event) {
    const form = event.target.closest('[data-s35-action]'); if (!form) return;
    event.preventDefault();
    const s = state.s35.summary, sale = form.dataset.s35Action === 'sale', id = form.dataset.s35Perfume;
    const row = (sale ? s.stock : s.central).find(item => item.perfume_id === id), quantity = Number(form.querySelector('input').value);
    if (!row || !Number.isInteger(quantity) || quantity < 1) return;
    if (sale && !window.confirm(`¿Registrar la venta de ${s35Pieces(quantity)} de ${row.name}?${s.mode === 'consignment' ? ` Se sumarán ${s35Money(quantity * 250)} a tu adeudo.` : ''}`)) return;
    s35Operate(JSON.stringify([form.dataset.s35Action, id, quantity]), form.querySelector('button'),
      key => rpc(sale ? 's35_register_sale' : 's35_reserve_central', { p_fayuca_id: s.id, p_perfume_id: id, p_quantity: quantity, p_request_id: key }),
      sale ? 'Venta registrada.' : 'Piezas apartadas.');
  }
  function s35ReleaseReservation(event) {
    const button = event.target.closest('[data-s35-release]'); if (!button) return;
    if (!window.confirm('¿Liberar este apartado? Las piezas quedarán disponibles para otras Fayucas.')) return;
    s35Operate('release:' + button.dataset.s35Release, button, () => rpc('s35_release_central_reservation', { p_reservation_id: button.dataset.s35Release }), 'Apartado liberado.');
  }

  function s35DestinationControl(item, editable) {
    if (!state.s35.enabled || state.s35.orderId !== state.order?.order_id) return '';
    const destination = state.s35.destinations.get(item.item_id) || 'regular';
    const label = destination === 'fayuca_restock' ? 'Resurtido Fayuca'
      : destination === 'fayuca_extra' ? 'Stock extra Fayuca' : 'Pedido habitual';
    if (!editable) return `<div class="s35-destination-note">🏪 Destino: ${esc(label)}</div>`;
    return `<label class="s35-destination-field">
      <span>Destino de este perfume</span>
      <select data-s35-destination="${esc(item.item_id)}" aria-label="Destino de ${esc(item.perfume_name)}">
        <option value="regular" ${destination === 'regular' ? 'selected' : ''}>Pedido habitual</option>
        <option value="fayuca_restock" ${destination === 'fayuca_restock' ? 'selected' : ''}>Fayuca · Resurtido</option>
        <option value="fayuca_extra" ${destination === 'fayuca_extra' ? 'selected' : ''}>Fayuca · Stock extra</option>
      </select>
    </label>`;
  }

  async function s35ChangeDestination(itemId, destination, select) {
    if (!state.s35.enabled || !orderIsEditable()) return;
    const item = state.orderItems.find(row => row.item_id === itemId);
    if (!item || !['regular','fayuca_restock','fayuca_extra'].includes(destination)) return;
    const old = state.s35.destinations.get(itemId) || 'regular';
    select.disabled = true;
    try {
      if (destination !== 'regular' && Number(item.sample_quantity || 0) > 1) {
        throw new Error('Para Fayuca se permite máximo una muestra por perfume. Edita la partida antes de asignarla.');
      }
      await rpc('s35_set_order_destination', {
        p_order_item_id: itemId, p_destination: destination
      });
      state.s35.destinations.set(itemId, destination);
      toast('Destino del perfume actualizado.');
      renderCartItems();
    } catch (error) {
      select.value = old;
      toast(error.message || 'No se pudo cambiar el destino.', true);
    } finally {
      select.disabled = false;
    }
  }

  function renderCartItems() {
    const editable = orderIsEditable();
    els.cartItems.innerHTML = state.orderItems.map(item => {
      const image = resolveImageUrl(item.image_url);
      const note = item.customer_note ? `<span class="cart-note">Cliente: <strong>${esc(item.customer_note)}</strong></span>` : '<span class="cart-note is-empty">Sin nota de cliente</span>';
      const adminCode = state.profile?.role === 'admin'
        ? (item.perfume_code || state.perfumes.find(perfume => perfume.id === item.perfume_id)?.code || '')
        : '';
      const presentation = item.presentation
        ? `<span class="cart-presentation">Presentación: <strong>${item.presentation === 'dama' ? 'Dama' : 'Caballero'}</strong></span>`
        : '';
      if (state.profile?.role === 'admin' || state.profile?.role === 'distributor') return `<article class="p29-cart-line" data-item-id="${esc(item.item_id)}">
        <div class="p29-cart-product"><div class="p29-cart-photo">${image ? `<img src="${esc(image)}" alt="${esc(item.perfume_name)}" loading="lazy">` : '<span>PRIVÉ</span>'}</div>
          <div class="p29-cart-description"><small>${esc(item.designer || '')}</small><h3>${esc(item.perfume_name || '')}</h3>
          ${adminCode ? `<span class="cart-code">Clave: <strong>${esc(adminCode)}</strong></span>` : ''}${presentation}${note}</div></div>
        <div class="p29-cart-units"><span><b>${Number(item.quantity || 0)}</b> perfumes</span><span><b>${Number(item.sample_quantity || 0)}</b> muestras</span></div>
        ${s35DestinationControl(item, editable)}
        ${editable ? `<div class="p29-line-actions"><button type="button" data-edit-item="${esc(item.item_id)}">✎ Editar</button><button type="button" data-duplicate-item="${esc(item.item_id)}">＋ Otra línea</button><button class="is-danger" type="button" data-delete-item="${esc(item.item_id)}">Eliminar</button></div>` : ''}
      </article>`;
      return `
        <article class="cart-item" data-item-id="${esc(item.item_id)}">
          <div class="cart-item-image">${image ? `<img src="${esc(image)}" alt="${esc(item.perfume_name)}">` : '<span>PRIVÉ</span>'}</div>
          <div class="cart-item-main">
            <small>${esc(item.designer || '')}</small>
            <h3>${esc(item.perfume_name || '')}</h3>
            ${adminCode ? `<span class="cart-code">Clave: <strong>${esc(adminCode)}</strong></span>` : ''}
            <div class="cart-item-stats"><span><b>${Number(item.quantity || 0)}</b> perfume${Number(item.quantity || 0) === 1 ? '' : 's'}</span><span><b>${Number(item.sample_quantity || 0)}</b> muestra${Number(item.sample_quantity || 0) === 1 ? '' : 's'}</span></div>
            ${presentation}
            ${note}
            ${editable ? `<div class="cart-item-actions"><button type="button" data-edit-item="${esc(item.item_id)}">Editar</button><button type="button" data-duplicate-item="${esc(item.item_id)}">Otra línea</button><button class="is-danger" type="button" data-delete-item="${esc(item.item_id)}">Eliminar</button></div>` : ''}
          </div>
        </article>`;
    }).join('');
  }

  function showLogin(message = '') {
    state.profile = null;
    setDistributorLayout(false);
    setAdminOrderLayout(false);
    state.order = null;
    state.orderItems = [];
    els.appView.hidden = true;
    els.sessionActions.hidden = true;
    if (els.adminPanelLink) els.adminPanelLink.hidden = true;
    els.floatingOrderBtn.hidden = true;
    closeCart();
    closeHistory();
    closeHistoryDetail();
    closeEditor();
    closeConfirmModal();
    closeSuccessModal();
    els.loginView.hidden = false;
    els.loginError.textContent = message;
    requestAnimationFrame(() => els.emailInput?.focus({ preventScroll: true }));
  }

  function showApp() {
    els.loginView.hidden = true;
    els.appView.hidden = false;
    els.sessionActions.hidden = false;
    if (els.adminPanelLink) els.adminPanelLink.hidden = state.profile?.role !== 'admin';
    const name = displayName();
    els.sessionBadge.textContent = state.session?.user?.email || name;
    els.welcomeTitle.textContent = `Hola, ${name}`;
    els.welcomeMeta.textContent = `${displayRole(state.profile?.role)} · Catálogo operativo PRIVÉ`;
    els.accountStatus.textContent = state.profile?.status === 'active' ? 'Activa' : String(state.profile?.status || '—');
    setAdminOrderLayout(state.profile?.role === 'admin');
    setDistributorLayout(state.profile?.role === 'distributor');
  }

  async function validateStoredSession() {
    state.session = readSession();
    if (!state.session?.access_token) return false;
    let response = await api('/auth/v1/user', { token: state.session.access_token });
    if (response.status === 401 && await refreshSession()) response = await api('/auth/v1/user', { token: state.session.access_token });
    if (!response.ok) return false;
    state.session.user = await response.json();
    saveSession(state.session);
    return true;
  }

  async function initializeSession() {
    setLoading(true, 'Validando sesión…');
    try {
      if (!await validateStoredSession()) {
        clearSession(); state.session = null; showLogin(); return;
      }
      await loadProfile();
      showApp();
      await Promise.all([loadPerfumes({ quiet: true }), loadOrder({ quiet: true })]);
      if (['admin','distributor'].includes(state.profile?.role)) loadAdminDiscovery();
      openAdminOrderEntry();
    } catch (error) {
      clearSession(); state.session = null; showLogin(error.message || 'No fue posible restaurar la sesión.');
    } finally { setLoading(false); }
  }

  // S29 V2: full-page navigation in the admin experience.
  const adminPageAnchors = new Map();
  function configureAdminPages(enabled) {
    const dock = $('#adminOrderDock');
    const pageNodes = [els.cartSheet, els.historySheet, els.editorModal, els.confirmModal, els.historyDetailModal, els.successModal];
    for (const page of pageNodes) {
      if (enabled && !adminPageAnchors.has(page)) {
        const anchor = document.createComment('original portal page position');
        page.before(anchor); adminPageAnchors.set(page, anchor);
        dock.before(page);
      } else if (!enabled && adminPageAnchors.has(page)) {
        const anchor = adminPageAnchors.get(page); anchor.after(page); anchor.remove(); adminPageAnchors.delete(page);
      }
      const panel = page.matches('.modal-layer') ? page.querySelector('[role="dialog"]') : page;
      if (panel) {
        panel.setAttribute('role', enabled ? 'region' : 'dialog');
        if (enabled) panel.removeAttribute('aria-modal'); else panel.setAttribute('aria-modal','true');
      }
    }
    for (const id of ['adminCatalogTitle','adminCartLinesTitle','adminContinueShopping']) $('#'+id).hidden = !enabled;
    $('.p29-search-icon').toggleAttribute('hidden', !enabled);
    $('#adminHomeDiscovery').hidden = !enabled;
    $('#s30Categories').hidden = !enabled;
    $('#s30CatalogResults').hidden = enabled;
    els.closeCartBtn.textContent = enabled ? '←' : '×';
    els.closeHistoryBtn.textContent = enabled ? '←' : '×';
    if (enabled) {
      els.closeCartBtn.setAttribute('aria-label','Volver al inicio');
      els.closeHistoryBtn.setAttribute('aria-label','Volver al inicio');
    } else {
      els.closeCartBtn.setAttribute('aria-label','Cerrar pedido');
      els.closeHistoryBtn.setAttribute('aria-label','Cerrar historial');
    }
  }
  function closeAdminTransientPages() {
    closeEditor(); closeConfirmModal(); closeHistoryDetail(); closeSuccessModal();
  }
  function adminPageTop() {
    if (['admin','distributor'].includes(state.profile?.role)) window.scrollTo({top:0,behavior:'auto'});
  }
  // S30.2: an editorial feature specifically for real new arrivals.
  function renderS30NewCard(item) {
    const card=document.createElement('button');card.type='button';card.className='s30-new-card';
    const part=(tag,cls,copy)=>{const el=document.createElement(tag);el.className=cls;if(copy)el.textContent=copy;return el;};
    const stage=part('span','s30-new-stage');
    const badge=part('span','s30-new-badge','✦ Nuevo');
    const glint=part('span','s30-new-glint','✧');glint.setAttribute('aria-hidden','true');
    const fallback=part('span','s30-new-fallback','Imagen no disponible');fallback.hidden=!!item.image_url;
    stage.append(badge,glint,fallback);
    if(item.image_url){
      const img=part('img','s30-new-bottle');img.alt='';img.loading='lazy';stage.append(img);
      window.PriveImages.bind(img,item.image_url,()=>{img.hidden=true;fallback.hidden=false;});
    }
    const copy=part('span','s30-new-copy');
    const category=part('span','s30-new-category',item.category||'');
    if(['Dama','Caballero','Unisex'].includes(item.category))category.dataset.category=item.category;
    category.hidden=!item.category;
    const name=part('strong','s30-new-name',item.name);
    const brand=part('small','s30-new-brand',item.designer||'');
    const action=part('span','s30-new-action');
    const soldOut=item.availability_status==='out_of_stock';
    card.dataset.soldOut=String(soldOut);
    card.disabled=soldOut;
    copy.append(category,name,brand,action);card.append(stage,copy);
    card.addEventListener('click',()=>openEditorForPerfume(item));
    updateS30NewAction(card);
    return card;
  }
  function updateS30NewAction(card) {
    const action=card.querySelector('.s30-new-action');
    action.textContent=card.dataset.soldOut==='true'?'Agotado':orderIsEditable()?'Agregar al pedido  +':'Pedido cerrado';
    card.classList.toggle('is-closed',!orderIsEditable());
  }
  function renderAdminDiscovery(target, rows, kind) {
    target.replaceChildren();
    const matching = (Array.isArray(rows) ? rows : []).filter(row => kind !== 'top' || row.scope === 'Todos');
    if (kind === 'top') matching.sort((a,b)=>Number(a.rank)-Number(b.rank));
    const products = matching.slice(0,5).map(row => ({row, item:state.perfumes.find(p=>String(p.id)===String(row.perfume_id))})).filter(x=>x.item);
    if(kind==='new')target.classList.toggle('s30-new-single',products.length===1);
    if (!products.length) { if(kind==='top')$('#adminEditorial').hidden=true;else if(kind==='new')$('#s30NewEditorial').hidden=true;updateS30CampaignDots(); const p = document.createElement('p');p.textContent=kind==='top'?'Aún no hay ranking disponible.':kind==='new'?'Aún no hay novedades este mes.':'No hay perfumes disponibles para explorar.';target.append(p);return; }
    for (const {row,item} of products) {
      if(kind==='new'){target.append(renderS30NewCard(item));continue;}
      const card=document.createElement('button');card.type='button';card.className='p29-rail-card';
      const stage=document.createElement('span');stage.className='p29-rail-stage';
      const tag=document.createElement('span');tag.className='p29-rail-tag';tag.textContent=kind==='top'?'#'+row.rank:'Nuevo';if(kind!=='explore')stage.append(tag);
      if (item.image_url) { const img=document.createElement('img');img.alt='';img.loading='lazy';stage.append(img);window.PriveImages.bind(img,item.image_url); }
      const name=document.createElement('strong');name.textContent=item.name;
      const add=document.createElement('span');add.className='p29-rail-add';add.textContent='+';
      const designer=document.createElement('small');designer.className='s30-rail-designer';designer.textContent=item.designer||'';card.append(stage,name,designer);
      if((kind==='top'||(kind==='explore'&&state.profile?.role==='distributor')) && ['Caballero','Dama','Unisex'].includes(item.category)){
        const category=document.createElement('span');category.className='s30-rail-category';category.dataset.category=item.category;category.textContent=item.category;
        card.className+=' s30-ranked-card';card.append(category);
      }
      if(state.profile?.role==='distributor' && item.availability_status==='out_of_stock'){card.disabled=true;add.textContent='Agotado';}
      card.append(add);card.addEventListener('click',()=>openEditorForPerfume(item));target.append(card);
    }
    if (kind==='top') {
      const item=products[0].item, banner=$('#adminEditorial'), img=$('#adminEditorialImage');
      $('#adminEditorialName').textContent=item.name;
      img.hidden=!item.image_url;if(item.image_url)window.PriveImages.bind(img,item.image_url);
      banner.onclick=()=>openEditorForPerfume(item);banner.hidden=false;
    } else if(kind==='new') {
      const item=products[0].item, banner=$('#s30NewEditorial'), img=$('#s30NewImage');
      $('#s30NewName').textContent=item.name;img.hidden=!item.image_url;
      if(item.image_url)window.PriveImages.bind(img,item.image_url);
      banner.onclick=()=>openEditorForPerfume(item);banner.hidden=false;
    }
    updateS30CampaignDots();
  }
  async function loadAdminDiscovery() {
    if (!['admin','distributor'].includes(state.profile?.role)) return;
    const profileId=state.profile.id;
    $('#adminEditorial').hidden=true;$('#s30NewEditorial').hidden=true;
    renderS30Explore();
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get=type=>parts.find(p=>p.type===type)?.value;const date=[get('year'),get('month'),get('day')].join('-');
    await Promise.allSettled([['adminTopRail','get_public_monthly_bestsellers','top'],['adminNewRail','get_public_monthly_arrivals','new']].map(async([id,rpcName,kind])=>{
      const target=$('#'+id);
      try{const rows=await rpc(rpcName,{p_month:date});if(state.profile?.id===profileId && ['admin','distributor'].includes(state.profile?.role))renderAdminDiscovery(target,rows,kind);}
      catch{target.textContent='No se pudo cargar esta sección.';}
    }));
  }

  // S30: authentic catalogue images, independent discovery and catalogue screens.
  function renderS30Explore() {
    const picks=[];
    for(const button of document.querySelectorAll('[data-s30-category]')) {
      const items=state.perfumes.filter(p=>p.category===button.dataset.s30Category && p.image_url && p.availability_status!=='out_of_stock');
      picks.push(...items.slice(0,2));
    }
    const img=$('#s30ExploreImage');
    if(picks[0]) {img.hidden=false;window.PriveImages.bind(img,picks[0].image_url);$('#s30ExploreEditorial').hidden=false;}
    renderAdminDiscovery($('#s30ExploreRail'),picks.map(p=>({perfume_id:p.id})),'explore');
    updateS30CampaignDots();
  }
  function s30CampaignSlides() {return Array.from($('#s30CampaignRail').children).filter(el=>!el.hidden);}
  function s30SlideIndex(slides) {
    const rail=$('#s30CampaignRail');
    return slides.reduce((best,el,i)=>Math.abs(el.offsetLeft-rail.scrollLeft)<Math.abs(slides[best].offsetLeft-rail.scrollLeft)?i:best,0);
  }
  function s30GoToCampaign(index) {
    const rail=$('#s30CampaignRail'), slides=s30CampaignSlides(), slide=slides[index];
    if(slide)rail.scrollTo({left:slide.offsetLeft,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  function updateS30CampaignDots() {
    const dots=$('#s30CampaignDots'),slides=s30CampaignSlides();
    dots.replaceChildren();dots.hidden=slides.length<2;
    const index=s30SlideIndex(slides);
    slides.forEach((slide,i)=>{
      const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','Ver campaña '+(i+1));
      button.setAttribute('aria-current',i===index?'true':'false');button.onclick=()=>{s30CampaignPause=Date.now()+15000;s30GoToCampaign(i);};
      dots.append(button);
    });
  }
  let s30CampaignPause=0;
  function adminOrderCatalog(category='all') {
    if(state.profile?.role==='distributor'){s31Navigate('catalog',category);return;}
    if(state.profile?.role!=='admin')return;
    closeAdminTransientPages();closeCart();closeHistory();
    state.adminCatalogPage=true;state.search='';els.searchInput.value='';state.category=category;state.visibleCount=PAGE_SIZE;
    els.categoryFilters.querySelectorAll('.filter-pill').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.category===category));
    applyFilters();setAdminCartTab(false);adminPageTop();
  }

  // S29 V1.2: same account, same order flows; only admin gets the app navigation.
  function setAdminOrderLayout(enabled) {
    document.body.classList.toggle('s29-admin-order', enabled);
    $('#portalThemeColor').setAttribute('content',enabled?'#ffffff':'#07090d');
    $('#portalColorScheme').setAttribute('content',enabled?'light':'dark');
    configureAdminPages(enabled);
    $('#adminOrderHeader').hidden = !enabled;
    $('#adminOrderDock').hidden = !enabled;
    if (!enabled && $('#adminOrderMenu').open) $('#adminOrderMenu').close();
    const toolbar = $('.catalog-toolbar');
    const orderOverview = $('.order-overview');
    if (enabled) {
      toolbar.parentNode.insertBefore(toolbar, $('#s30Categories'));
      $('#s30TopSection').after(orderOverview);
      state.adminCatalogPage=false;
      setAdminCartTab(false);
      $('#adminOrderName').textContent = displayName();
      els.welcomeMeta.textContent = 'Tu pedido personal';
      els.adminPanelLink.href = '../admin/?apartado=panel';
    } else {
      toolbar.parentNode.insertBefore(orderOverview, toolbar);
    }
  }
  function setAdminCartTab(active) {
    if (state.profile?.role !== 'admin') return;
    const home = $('#adminOrderHome'), cart = $('#adminOrderCart'), account = $('#adminOrderAccountTab'), catalog=$('#s30CatalogTab');
    const browsing=Boolean(state.adminCatalogPage || state.search?.trim() || state.category!=='all' && state.category);
    const selected = active === 'history' ? account : (active ? cart : browsing ? catalog : home);
    $('#s30OrderBrand').textContent=active==='history'?'Mis pedidos':active?'Mi pedido':browsing?'Catálogo':'PRIVÉ';
    [home,catalog,cart,account].forEach(tab => {
      tab.classList.toggle('is-active', tab === selected);
      if (tab === selected) tab.setAttribute('aria-current','page'); else tab.removeAttribute('aria-current');
    });
  }
  function adminOrderHome() {
    if(state.profile?.role==='distributor'){s31Navigate('home');return;}
    closeAdminTransientPages(); closeCart(); closeHistory();
    if(state.profile?.role==='admin') {
      state.adminCatalogPage=false;state.search='';els.searchInput.value='';state.category='all';state.visibleCount=PAGE_SIZE;
      els.categoryFilters.querySelectorAll('.filter-pill').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.category==='all'));
      applyFilters();setAdminCartTab(false);
    }
    window.scrollTo({top:0, behavior:'auto'});
  }

  // S31: shared presentation primitives, independent distributor-only navigation.
  const s31OnlyIds=['s31HeaderAccount','s31HistoryTab','s31AccountTab','s31MenuCatalog','s31MenuAccount','s31MenuStats'];
  function setDistributorLayout(enabled) {
    document.body.classList.toggle('s31-distributor',enabled);
    for(const id of s31OnlyIds)$('#'+id).hidden=!enabled;
    document.querySelectorAll('[data-s31-admin-only]').forEach(el=>el.hidden=enabled);
    $('#s31DrawerRole').textContent=enabled?'Distribuidor':'Administrador · Distribuidor';
    $('#adminMenuHome span').textContent=enabled?'Inicio':'Inicio · agregar perfumes';
    $('#s31AccountPage').hidden=true;$('#s31StatsPage').hidden=true;$('#s35FayucaPage').hidden=true;
    s35ShowFayucaMenu(false);state.s35.summary=null;state.s35.requests={};$('#s35FayucaBody').innerHTML='';
    if(!enabled){state.s31Page=null;return;}
    // Legacy class is purely visual. Authorization still checks profile.role.
    document.body.classList.add('s29-admin-order');
    $('#portalThemeColor').setAttribute('content','#ffffff');$('#portalColorScheme').setAttribute('content','light');
    configureAdminPages(true);
    $('#adminOrderHeader').hidden=false;$('#adminOrderDock').hidden=false;
    $('.catalog-toolbar').parentNode.insertBefore($('.catalog-toolbar'),$('#s30Categories'));
    $('#s30TopSection').after($('.order-overview'));
    $('#adminOrderName').textContent=displayName();
    els.welcomeMeta.textContent='Encuentra tu próximo perfume';
    state.s31Page='home';state.search='';state.category='all';els.searchInput.value='';
    els.categoryFilters.querySelectorAll('.filter-pill').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.category==='all'));
    s31SetTab('home');
  }
  function s31SetTab(view) {
    const tabs={home:'adminOrderHome',catalog:'s30CatalogTab',cart:'adminOrderCart',history:'s31HistoryTab',account:'s31AccountTab'};
    const active=tabs[['stats','fayuca'].includes(view)?'account':view];
    const titles={home:'PRIVÉ',catalog:'Catálogo',cart:'Mi pedido',history:'Mis pedidos',account:'Mi cuenta',stats:'Estadísticas',fayuca:'Mi Fayuca'};
    $('#s30OrderBrand').textContent=titles[view]||'PRIVÉ';
    for(const id of Object.values(tabs)){
      const tab=$('#'+id);tab.classList.toggle('is-active',id===active);
      if(id===active)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
    }
    $('#adminOrderAccountTab').classList.remove('is-active');$('#adminOrderAccountTab').removeAttribute('aria-current');
  }
  function s31RenderBrowse() {
    const catalogPage=state.s31Page==='catalog'||Boolean(state.search.trim()||state.category!=='all');
    $('#adminHomeDiscovery').hidden=catalogPage;$('#s30Categories').hidden=catalogPage;$('#s30CatalogResults').hidden=!catalogPage;
    const title=$('#adminCatalogTitle');title.textContent=state.search.trim()?'Resultados':state.category;title.hidden=!state.search.trim()&&state.category==='all';
    if(!els.appView.hidden){state.s31Page=catalogPage?'catalog':'home';s31SetTab(state.s31Page);}
  }
  function s31Navigate(view,category='all') {
    if(state.profile?.role!=='distributor'||!['home','catalog','cart','history','account','stats','fayuca'].includes(view)||(view==='fayuca'&&!state.s35.hasFayuca))return;
    closeAdminTransientPages();
    if($('#adminOrderMenu').open)$('#adminOrderMenu').close();
    els.appView.hidden=!['home','catalog'].includes(view);
    els.cartSheet.hidden=view!=='cart';els.historySheet.hidden=view!=='history';
    els.cartBackdrop.hidden=true;els.historyBackdrop.hidden=true;
    $('#s31AccountPage').hidden=view!=='account';$('#s31StatsPage').hidden=view!=='stats';$('#s35FayucaPage').hidden=view!=='fayuca';
    document.body.classList.remove('sheet-open','modal-open');
    state.s31Page=view;
    if(view==='home'||view==='catalog'){
      state.search='';els.searchInput.value='';state.category=category;state.visibleCount=PAGE_SIZE;
      els.categoryFilters.querySelectorAll('.filter-pill').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.category===category));
      applyFilters();
    }
    if(view==='account')s31RenderAccount();
    if(view==='stats')s31LoadStats();
    if(view==='fayuca')s35LoadFayuca();
    s31SetTab(view);window.scrollTo({top:0,behavior:'auto'});
  }
  function s31RenderAccount() {
    if(state.profile?.role!=='distributor')return;
    const name=displayName();$('#s31ProfileName').textContent=name;
    $('#s31Initials').textContent=name.trim().split(/\s+/).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join('');
    $('#s31ProfileEmail').textContent=state.session?.user?.email||'';
    const total=totalsFromItems().perfumes;
    $('#s31GoalCount').textContent=total+' / '+DISCOUNT_GOAL;
    $('#s31GoalProgress').value=Math.min(total,DISCOUNT_GOAL);
    $('#s31GoalCopy').textContent=progressCopy(total).message;
    $('#s31CycleName').textContent=state.order?.cycle_name||'Próximo corte PRIVÉ';
    $('#s31CycleCutoff').textContent=state.order?.cutoff_at?formatCutoff(state.order.cutoff_at):'Fecha no disponible';
  }
  function s31HistoryStats(rows,now=new Date()) {
    const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit'});
    const key=formatter.format(now);
    const all=(Array.isArray(rows)?rows:[]).filter(row=>row&&row.confirmed_at&&!isNaN(Date.parse(row.confirmed_at)));
    const month=all.filter(row=>formatter.format(new Date(row.confirmed_at))===key);
    const totals=list=>({perfumes:list.reduce((n,r)=>n+Number(r.total_perfumes||0),0),samples:list.reduce((n,r)=>n+Number(r.total_samples||0),0),orders:list.length});
    return {month:totals(month),all:totals(all)};
  }
  async function s31LoadStats() {
    const profileId=state.profile?.id;
    const status=$('#s31StatsStatus');
    for(const prefix of ['Month','All'])for(const key of ['Perfumes','Samples','Orders'])$('#s31'+prefix+key).textContent='—';
    status.textContent='Cargando tus pedidos…';
    try{
      const rows=await rpc('get_my_confirmed_order_history');
      if(state.profile?.role!=='distributor'||state.profile.id!==profileId)return;
      const stats=s31HistoryStats(rows);
      for(const [prefix,values] of [['Month',stats.month],['All',stats.all]]){
        $('#s31'+prefix+'Perfumes').textContent=values.perfumes;
        $('#s31'+prefix+'Samples').textContent=values.samples;
        $('#s31'+prefix+'Orders').textContent=values.orders;
      }
      status.textContent='Unidades de tus pedidos confirmados';
    }catch{if(state.profile?.role==='distributor'&&state.profile.id===profileId)status.textContent='No se pudieron cargar tus estadísticas. Vuelve a intentarlo desde Mi cuenta.';}
  }

  // S29 V1.1: the admin home links to existing personal-order flows.
  // No product is added automatically; the existing editor/confirmation rules still apply.
  function openAdminOrderEntry() {
    if (state.profile?.role !== 'admin') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('entrada') !== 'pedido') return;
    const perfumeId = url.searchParams.get('perfume');
    const view = url.searchParams.get('vista');
    ['entrada','perfume','vista'].forEach(key => url.searchParams.delete(key));
    window.history.replaceState(window.history.state, '', url.href);
    if (perfumeId) {
      const perfume = state.perfumes.find(item => String(item.id) === perfumeId);
      if (perfume) openEditorForPerfume(perfume);
      else toast('Este perfume ya no está disponible en el catálogo.', true);
    } else if (view === 'carrito') openCart();
    else if (view === 'historial') openHistory();
    else if (view === 'catalogo') adminOrderCatalog();
    else els.searchInput.scrollIntoView({block:'start', behavior:'auto'});
  }

  function openCart() {
    if (!state.order) return;
    renderOrderUI();
    if(state.profile?.role==='distributor'){s31Navigate('cart');return;}
    if (state.profile?.role === 'admin') {
      closeAdminTransientPages(); closeHistory();
      els.appView.hidden = true;
      els.cartBackdrop.hidden = true;
      els.cartSheet.hidden = false;
      document.body.classList.remove('sheet-open');
      setAdminCartTab(true); adminPageTop();
    } else {
      els.cartBackdrop.hidden = false; els.cartSheet.hidden = false;
      document.body.classList.add('sheet-open');
    }
  }

  function closeCart() {
    if(state.profile?.role==='distributor'){s31Navigate('home');return;}
    els.cartBackdrop.hidden = true;
    els.cartSheet.hidden = true;
    document.body.classList.remove('sheet-open');
    setAdminCartTab(false);
    if (state.profile?.role === 'admin' && els.historySheet.hidden) els.appView.hidden = false;
  }

  function openEditorForPerfume(perfume, { quantity = 1, samples = 0, note = '', presentation = null, item = null } = {}) {
    if (perfume?.availability_status === 'out_of_stock' && !item) { toast('Este perfume está agotado temporalmente y no puede agregarse.', true); return; }
    if (!orderIsEditable()) { toast('Este pedido está cerrado y no puede editarse.', true); return; }
    state.selectedPerfume = perfume;
    state.editingItem = item;
    state.editorMode = item ? 'edit' : 'add';
    const image = resolveImageUrl(perfume.image_url);
    els.editorDesigner.textContent = perfume.designer || '';
    els.editorTitle.textContent = item ? 'Editar perfume' : 'Agregar al pedido';
    els.editorPerfume.textContent = perfume.name || '';
    els.itemQuantity.value = Math.max(1, Number(quantity || 1));
    els.itemSamples.value = Math.max(0, Number(samples || 0));
    els.itemNote.value = note || '';
    // El campo solo aparece si el servidor confirmó el permiso Fayuca.
    const s35Field = $('#s35EditorDestinationField');
    const s35Input = $('#s35EditorDestination');
    const s35CanChoose = state.s35.enabled && state.s35.orderId === state.order?.order_id;
    s35Field.hidden = !s35CanChoose;
    s35Input.value = s35CanChoose && item
      ? (state.s35.destinations.get(item.item_id) || 'regular') : 'regular';
    s35Input.disabled = !s35CanChoose;

    const isUnisex = norm(perfume.category) === 'unisex';
    els.presentationField.hidden = !isUnisex;
    els.presentationCaballero.checked = isUnisex && presentation === 'caballero';
    els.presentationDama.checked = isUnisex && presentation === 'dama';

    if (isUnisex && !presentation) {
      els.presentationCaballero.checked = false;
      els.presentationDama.checked = false;
    }

    els.saveItemBtn.textContent = item ? 'Guardar cambios' : 'Agregar al pedido';
    if (image) {
      els.editorImage.src = image; els.editorImage.alt = perfume.name || ''; els.editorImage.hidden = false; els.editorImageFallback.hidden = true;
      els.editorImage.onerror = () => { els.editorImage.hidden = true; els.editorImageFallback.hidden = false; };
    } else {
      els.editorImage.hidden = true; els.editorImageFallback.hidden = false;
    }
    els.editorModal.hidden = false;
    document.body.classList.add('modal-open');
    if (['admin','distributor'].includes(state.profile?.role)) window.scrollTo({top:0,behavior:'auto'});
    else setTimeout(() => els.itemNote.focus({ preventScroll: true }), 80);
  }

  function closeEditor() {
    els.editorModal.hidden = true;
    state.selectedPerfume = null;
    state.editingItem = null;
    els.presentationCaballero.checked = false;
    els.presentationDama.checked = false;
    els.presentationField.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function openConfirmModal() {
    if (!orderIsEditable() || state.orderItems.length === 0) return;
    const totals = totalsFromItems();
    els.confirmPerfumes.textContent = totals.perfumes;
    els.confirmSamples.textContent = totals.samples;
    const progress = progressCopy(totals.perfumes);
    els.confirmDiscountNotice.classList.toggle('is-complete', progress.complete);
    els.confirmDiscountNotice.innerHTML = progress.complete
      ? `<strong>¡Meta alcanzada!</strong><span>Completaste ${totals.perfumes} perfumes en este pedido. Consulta con tu vendedor para que te apliquen el descuento adicional.</span>`
      : `<strong>Antes de enviarlo:</strong><span>${esc(progress.message)} ¿Deseas agregar más perfumes o enviar tu pedido así?</span>`;
    els.confirmAcknowledge.checked = false;
    els.finalConfirmBtn.disabled = true;
    els.confirmModal.hidden = false;
    document.body.classList.add('modal-open');
    adminPageTop();
  }

  function closeConfirmModal() {
    els.confirmModal.hidden = true;
    els.confirmAcknowledge.checked = false;
    els.finalConfirmBtn.disabled = true;
    document.body.classList.remove('modal-open');
  }

  async function saveEditorItem() {
    const quantity = Math.max(1, Number.parseInt(els.itemQuantity.value, 10) || 1);
    const samples = Math.max(0, Number.parseInt(els.itemSamples.value, 10) || 0);
    const note = els.itemNote.value.trim();
    const isUnisex = norm(state.selectedPerfume?.category) === 'unisex';
    const selectedPresentation = isUnisex
      ? (els.presentationCaballero.checked ? 'caballero' : (els.presentationDama.checked ? 'dama' : null))
      : null;

    if (!state.order?.order_id || !state.selectedPerfume?.id) throw new Error('No fue posible identificar el pedido o perfume.');
    if (isUnisex && !selectedPresentation) throw new Error('Este perfume es unisex. Selecciona Caballero o Dama.');
    const s35CanChoose = state.s35.enabled && state.s35.orderId === state.order?.order_id
      && state.profile?.role === 'distributor';
    const s35Destination = s35CanChoose ? $('#s35EditorDestination').value : 'regular';
    if (s35Destination !== 'regular' && samples > 1) {
      throw new Error('En Fayuca se permite solo una muestra asociada a este perfume.');
    }

    if (state.editorMode === 'edit' && state.editingItem?.item_id) {
      await rpc(s35CanChoose ? 's35_update_order_item_with_destination' : 'portal_update_order_item', {
        p_item_id: state.editingItem.item_id,
        p_quantity: quantity,
        p_sample_quantity: samples,
        p_customer_note: note || null,
        p_presentation: selectedPresentation,
        ...(s35CanChoose ? { p_destination: s35Destination } : {})
      });
      toast('Cambios guardados.');
    } else {
      await rpc(s35CanChoose && s35Destination !== 'regular'
        ? 's35_add_order_item_with_destination' : 'portal_add_order_item', {
        p_order_id: state.order.order_id,
        p_perfume_id: state.selectedPerfume.id,
        p_quantity: quantity,
        p_sample_quantity: samples,
        p_customer_note: note || null,
        p_presentation: selectedPresentation,
        ...(s35CanChoose && s35Destination !== 'regular' ? { p_destination: s35Destination } : {})
      });
      toast('Perfume agregado al pedido.');
      if(state.profile?.role==='admin'){
        const cart=$('#adminOrderCart');cart.classList.remove('s30-cart-pulse');void cart.offsetWidth;cart.classList.add('s30-cart-pulse');
      }
    }
    closeEditor();
    await loadOrder({ quiet: true });
  }

  async function deleteItem(itemId) {
    const item = state.orderItems.find(x => x.item_id === itemId);
    if (!item) return;
    if (!window.confirm(`¿Eliminar ${item.perfume_name} de tu pedido?`)) return;
    setLoading(true, 'Eliminando…');
    try {
      await rpc('portal_delete_order_item', { p_item_id: itemId });
      await loadOrder({ quiet: true });
      toast('Producto eliminado del pedido.');
    } catch (error) { toast(error.message || 'No se pudo eliminar el producto.', true); }
    finally { setLoading(false); }
  }

  async function confirmOrder() {
    if (!state.order?.order_id) return;
    const confirmedOrderId = state.order.order_id;
    const totalsBefore = totalsFromItems();
    setLoading(true, 'Confirmando pedido…');
    try {
      const result = await rpc('confirm_order', { p_order_id: confirmedOrderId });
      const row = Array.isArray(result) ? result[0] : result;
      state.lastConfirmedOrderId = confirmedOrderId;
      state.history = [];
      closeConfirmModal();
      await loadOrder({ quiet: true });

      const progress = progressCopy(totalsBefore.perfumes);
      els.successFolio.textContent = row?.folio ? `Folio ${row.folio}` : 'Pedido confirmado';
      els.successDiscountNotice.classList.toggle('is-complete', progress.complete);
      els.successDiscountNotice.innerHTML = progress.complete
        ? `<strong>¡Felicidades!</strong><span>Completaste el mínimo de 15 perfumes para el descuento adicional. Consulta con tu vendedor.</span>`
        : `<strong>Pedido registrado.</strong><span>${esc(progress.message)}</span>`;
      els.successModal.hidden = false;
      document.body.classList.add('modal-open');
      adminPageTop();
      toast(`Pedido confirmado${row?.folio ? ` · ${row.folio}` : ''}.`);
    } catch (error) { toast(error.message || 'No fue posible confirmar el pedido.', true); }
    finally { setLoading(false); }
  }


  async function loadHistory({ force = false } = {}) {
    if (state.history.length && !force) {
      renderHistory();
      return;
    }
    const rows = await rpc('get_my_confirmed_order_history');
    state.history = Array.isArray(rows) ? rows : [];
    renderHistory();
  }

  function renderHistory() {
    els.historyEmpty.hidden = state.history.length !== 0;
    els.historyList.innerHTML = state.history.map(order => `
      <article class="portal-history-card" data-history-order="${esc(order.order_id)}">
        <div class="history-card-top">
          <div>
            <small>${esc(order.cycle_name || 'Pedido confirmado')}</small>
            <h3>${esc(order.folio || 'Sin folio')}</h3>
            <span>${esc(formatDateTime(order.confirmed_at))}</span>
          </div>
          <span class="order-state-badge is-closed">Pedido cerrado</span>
        </div>
        <div class="history-card-totals">
          <span><strong>${Number(order.total_perfumes || 0)}</strong> perfumes</span>
          <span><strong>${Number(order.total_samples || 0)}</strong> muestras</span>
        </div>
        <div class="history-card-actions">
          <button class="secondary-btn" type="button" data-history-action="detail">Ver pedido</button>
          <button class="text-btn" type="button" data-history-action="xlsx">Excel</button>
          <button class="text-btn" type="button" data-history-action="pdf">PDF</button>
        </div>
      </article>
    `).join('');
  }

  async function openHistory() {
    if(state.profile?.role==='distributor')s31Navigate('history');
    else if (state.profile?.role === 'admin') {
      closeAdminTransientPages(); closeCart();
      els.appView.hidden = true; els.historyBackdrop.hidden = true; els.historySheet.hidden = false;
      document.body.classList.remove('sheet-open'); setAdminCartTab('history'); adminPageTop();
    } else {
      els.historyBackdrop.hidden = false; els.historySheet.hidden = false;
      document.body.classList.add('sheet-open');
    }
    setLoading(true, 'Cargando tus pedidos…');
    try {
      await loadHistory();
    } catch (error) {
      toast(error.message || 'No fue posible cargar tu historial.', true);
    } finally {
      setLoading(false);
    }
  }

  function closeHistory() {
    if(state.profile?.role==='distributor'){s31Navigate('home');return;}
    els.historyBackdrop.hidden = true;
    els.historySheet.hidden = true;
    document.body.classList.remove('sheet-open');
    if (state.profile?.role === 'admin' && els.cartSheet.hidden) { els.appView.hidden = false; setAdminCartTab(false); }
  }

  // S35: clasificación confirmada consultada por ID; no incluye claves privadas.
  async function s35ConfirmedDestinations(orderId) {
    if (state.profile?.role !== 'distributor') return null;
    try {
      const response = await authedRequest(
        '/rest/v1/s35_fayucas?select=id&distributor_id=eq.' +
        encodeURIComponent(state.profile.id) + '&enabled=eq.true&limit=1'
      );
      if (!response.ok) return null;
      const fayucas = await response.json();
      if (!Array.isArray(fayucas) || fayucas.length !== 1) return null;
      const rows = await rpc('s35_my_order_destinations', { p_order_id: orderId });
      if (!Array.isArray(rows)) return null;
      return new Map(rows.map(row => [row.order_item_id, row.destination]));
    } catch (error) {
      console.warn('S35: destinos confirmados temporalmente no disponibles.', error);
      return null;
    }
  }

  async function openHistoryDetail(orderId) {
    state.historyDetailOrderId = orderId;
    setLoading(true, 'Cargando pedido…');
    try {
      const rows = await rpc('get_confirmed_order_report', { p_order_id: orderId });
      if (!Array.isArray(rows) || !rows.length) throw new Error('No se encontró el detalle de este pedido.');
      const s35Destinations = await s35ConfirmedDestinations(orderId);
      const first = rows[0];
      const totalPerfumes = rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
      const totalSamples = rows.reduce((sum, row) => sum + Number(row.sample_quantity || 0), 0);
      els.historyDetailTitle.textContent = first.folio || 'Pedido confirmado';
      els.historyDetailMeta.textContent = `${first.cycle_name || ''} · ${formatDateTime(first.confirmed_at)}`;
      els.historyDetailSummary.innerHTML = `
        <div><small>Perfumes</small><strong>${totalPerfumes}</strong></div>
        <div><small>Muestras</small><strong>${totalSamples}</strong></div>
      `;
      els.historyDetailItems.innerHTML = rows.map(row => `
        <article class="history-detail-item">
          <div>
            <small>${esc(row.designer || '')}</small>
            <h3>${esc(row.perfume_name || '')}</h3>
            ${state.profile?.role === 'admin' && row.perfume_code ? `<span class="history-code">Clave: <strong>${esc(row.perfume_code)}</strong></span>` : ''}
            ${row.presentation ? `<span>Presentación: <strong>${esc(presentationLabel(row.presentation))}</strong></span>` : ''}
            ${row.customer_note ? `<span>Cliente: <strong>${esc(row.customer_note)}</strong></span>` : ''}
            ${s35Destinations ? `<span class="s35-destination-note">🏪 ${esc(s35Destinations.get(row.item_id) === 'fayuca_restock' ? 'Fayuca · Resurtido' : s35Destinations.get(row.item_id) === 'fayuca_extra' ? 'Fayuca · Stock extra' : 'Pedido habitual')}</span>` : ''}
          </div>
          <div class="history-line-totals">
            <span><b>${Number(row.quantity || 0)}</b> perfumes</span>
            <span><b>${Number(row.sample_quantity || 0)}</b> muestras</span>
          </div>
        </article>
      `).join('');
      els.historyDetailModal.hidden = false;
      document.body.classList.add('modal-open');
      adminPageTop();
    } catch (error) {
      toast(error.message || 'No fue posible abrir el pedido.', true);
    } finally {
      setLoading(false);
    }
  }

  function closeHistoryDetail() {
    els.historyDetailModal.hidden = true;
    state.historyDetailOrderId = null;
    document.body.classList.remove('modal-open');
  }

  function closeSuccessModal() {
    els.successModal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  async function downloadIndividual(orderId, type) {
    if (!orderId) throw new Error('No se pudo identificar el pedido.');
    const isPdf = type === 'pdf';
    await downloadEdge(
      isPdf ? 'generate-user-order-pdf' : 'generate-user-order-excel',
      { order_id: orderId },
      isPdf ? 'PRIVE-PEDIDO-INDIVIDUAL.pdf' : 'PRIVE-PEDIDO-INDIVIDUAL.xlsx'
    );
  }

  els.loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    els.loginError.textContent = '';
    els.loginBtn.disabled = true;
    setLoading(true, 'Iniciando sesión…');
    try {
      const email = els.emailInput.value.trim();
      const password = els.passwordInput.value;
      const response = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
      if (!response.ok) {
        const error = await parseError(response);
        if (/invalid login credentials/i.test(error.message)) throw new Error('Correo o contraseña incorrectos.');
        throw error;
      }
      state.session = await response.json();
      saveSession(state.session);
      await loadProfile();
      showApp();
      await Promise.all([loadPerfumes({ quiet: true }), loadOrder({ quiet: true })]);
      if (['admin','distributor'].includes(state.profile?.role)) loadAdminDiscovery();
      openAdminOrderEntry();
      els.passwordInput.value = '';
    } catch (error) {
      clearSession(); state.session = null;
      els.loginError.textContent = /failed to fetch/i.test(String(error?.message)) ? 'No se pudo conectar con PRIVÉ Sistema. Revisa tu conexión e inténtalo de nuevo.' : (error.message || 'No fue posible iniciar sesión.');
    } finally { setLoading(false); els.loginBtn.disabled = false; }
  });


  if (els.adminPanelLink) {
    els.adminPanelLink.addEventListener('click', event => {
      if (state.profile?.role !== 'admin') return;
      event.preventDefault();
      if (state.session) saveSession(state.session);
      window.location.assign('../admin/?apartado=panel');
    });
  }

  els.logoutBtn.addEventListener('click', async () => {
    setLoading(true, 'Cerrando sesión…');
    try { if (state.session?.access_token) await api('/auth/v1/logout', { method: 'POST', token: state.session.access_token }).catch(() => {}); }
    finally {
      clearSession();
      localStorage.removeItem('prive-admin-session-v1');
      state.session = null;
      state.profile = null;
      state.perfumes = [];
      state.filtered = [];
      state.codeMatchIds = [];
      state.codeLookupQuery = '';
      state.codeLookupPending = false;
      state.order = null;
      state.orderItems = [];
      state.selectedPerfume = null;
      state.editingItem = null;
      els.catalogGrid.innerHTML = '';
      window.location.reload();
    }
  });


  const adminOrderMenu = $('#adminOrderMenu');
  const adminOrderMenuBtn = $('#adminOrderMenuBtn');
  adminOrderMenuBtn.addEventListener('click', () => {
    if (['admin','distributor'].includes(state.profile?.role) && !adminOrderMenu.open) {
      adminOrderMenu.showModal(); adminOrderMenuBtn.setAttribute('aria-expanded','true');
    }
  });
  $('#adminOrderMenuClose').addEventListener('click', () => adminOrderMenu.close());
  adminOrderMenu.addEventListener('close', () => adminOrderMenuBtn.setAttribute('aria-expanded','false'));
  adminOrderMenu.addEventListener('click', event => {
    if (event.target !== adminOrderMenu) return;
    const r = adminOrderMenu.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) adminOrderMenu.close();
  });
  $('#adminContinueShopping').addEventListener('click', adminOrderHome);
  $('#adminOrderHome').addEventListener('click', adminOrderHome);
  $('#s30CatalogTab').addEventListener('click',()=>adminOrderCatalog());
  $('#s30SeeCatalog').addEventListener('click',()=>adminOrderCatalog());
  $('#s30ExploreEditorial').addEventListener('click',()=>adminOrderCatalog());
  document.querySelectorAll('[data-s30-category]').forEach(btn=>btn.addEventListener('click',()=>adminOrderCatalog(btn.dataset.s30Category)));
  const campaignRail=$('#s30CampaignRail');
  campaignRail.addEventListener('scroll',()=>{
    const active=s30SlideIndex(s30CampaignSlides());
    Array.from($('#s30CampaignDots').children).forEach((b,i)=>b.setAttribute('aria-current',i===active?'true':'false'));
  },{passive:true});
  campaignRail.addEventListener('pointerdown',()=>{s30CampaignPause=Date.now()+15000;},{passive:true});
  setInterval(()=>{
    if(!['admin','distributor'].includes(state.profile?.role)||document.hidden||els.appView.hidden||$('#adminHomeDiscovery').hidden||Date.now()<s30CampaignPause||campaignRail.matches(':focus-within')||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const slides=s30CampaignSlides();
    if(slides.length>1)s30GoToCampaign((s30SlideIndex(slides)+1)%slides.length);
  },6500);
  $('#adminOrderCart').addEventListener('click', openCart);
  for (const [id, action] of [['adminMenuHome',adminOrderHome],['adminMenuCart',openCart],['adminMenuHistory',openHistory],['adminMenuLogout',()=>els.logoutBtn.click()]]) {
    $('#'+id).addEventListener('click', () => {
      if (!['admin','distributor'].includes(state.profile?.role)) return;
      adminOrderMenu.close(); action();
    });
  }

  for(const [id,action] of [
    ['s31HeaderAccount',()=>s31Navigate('account')],['s31AccountTab',()=>s31Navigate('account')],
    ['s31HistoryTab',openHistory],['s31AccountHistory',openHistory],['s31StatsHistory',openHistory],
    ['s31MenuCatalog',()=>s31Navigate('catalog')],['s31MenuAccount',()=>s31Navigate('account')],
    ['s31MenuStats',()=>s31Navigate('stats')],['s31AccountStats',()=>s31Navigate('stats')],
    ['s31StatsBack',()=>s31Navigate('account')],
    ['s35AccountFayuca',()=>s31Navigate('fayuca')],['s35MenuFayuca',()=>s31Navigate('fayuca')],['s35FayucaBack',()=>s31Navigate('account')],['s35FayucaReload',()=>s35LoadFayuca()],
    ['s31AccountCart',openCart],['s31AccountLogout',()=>els.logoutBtn.click()]
  ])$('#'+id).addEventListener('click',()=>{if(state.profile?.role==='distributor')action();});

  $('#s35FayucaBody').addEventListener('submit', s35SubmitOperation);
  $('#s35FayucaBody').addEventListener('click', s35ReleaseReservation);
  $('#s35FayucaBody').addEventListener('input', event => { if (event.target.id === 's35CentralSearch') s35RenderCentral(); });

  els.historyBtn.addEventListener('click', openHistory);
  els.closeHistoryBtn.addEventListener('click', closeHistory);
  els.historyBackdrop.addEventListener('click', closeHistory);

  els.historyList.addEventListener('click', async event => {
    const card = event.target.closest('[data-history-order]');
    const action = event.target.closest('[data-history-action]');
    if (!card || !action) return;
    const orderId = card.dataset.historyOrder;
    try {
      if (action.dataset.historyAction === 'detail') await openHistoryDetail(orderId);
      if (action.dataset.historyAction === 'xlsx') await downloadIndividual(orderId, 'xlsx');
      if (action.dataset.historyAction === 'pdf') await downloadIndividual(orderId, 'pdf');
    } catch (error) {
      toast(error.message || 'No fue posible completar la acción.', true);
    }
  });

  els.closeHistoryDetailBtn.addEventListener('click', closeHistoryDetail);
  els.historyDetailModal.addEventListener('click', event => { if (event.target === els.historyDetailModal) closeHistoryDetail(); });
  els.historyDetailExcelBtn.addEventListener('click', () => downloadIndividual(state.historyDetailOrderId, 'xlsx').catch(error => toast(error.message, true)));
  els.historyDetailPdfBtn.addEventListener('click', () => downloadIndividual(state.historyDetailOrderId, 'pdf').catch(error => toast(error.message, true)));

  els.closedOrderExcelBtn.addEventListener('click', () => downloadIndividual(state.order?.order_id, 'xlsx').catch(error => toast(error.message, true)));
  els.closedOrderPdfBtn.addEventListener('click', () => downloadIndividual(state.order?.order_id, 'pdf').catch(error => toast(error.message, true)));

  els.successExcelBtn.addEventListener('click', () => downloadIndividual(state.lastConfirmedOrderId, 'xlsx').catch(error => toast(error.message, true)));
  els.successPdfBtn.addEventListener('click', () => downloadIndividual(state.lastConfirmedOrderId, 'pdf').catch(error => toast(error.message, true)));
  els.successCloseBtn.addEventListener('click', closeSuccessModal);
  els.successModal.addEventListener('click', event => { if (event.target === els.successModal) closeSuccessModal(); });

  els.searchInput.addEventListener('input', () => {
    state.search = els.searchInput.value;
    state.visibleCount = PAGE_SIZE;
    applyFilters();
    resolveCodeSearch(state.search);
  });
  els.categoryFilters.addEventListener('click', event => {
    const btn = event.target.closest('[data-category]'); if (!btn) return;
    state.category = btn.dataset.category || 'all'; state.visibleCount = PAGE_SIZE;
    els.categoryFilters.querySelectorAll('.filter-pill').forEach(node => node.classList.toggle('is-active', node === btn)); applyFilters();
  });
  els.loadMoreBtn.addEventListener('click', () => { state.visibleCount += PAGE_SIZE; renderCatalog(); });
  els.refreshBtn.addEventListener('click', async () => {
    setLoading(true, 'Actualizando catálogo…');
    try { await Promise.all([loadPerfumes({ quiet: true }), loadOrder({ quiet: true })]); if(['admin','distributor'].includes(state.profile?.role))loadAdminDiscovery(); toast('Catálogo y pedido actualizados.'); }
    catch (error) { toast(error.message || 'No se pudo actualizar.', true); }
    finally { setLoading(false); }
  });

  els.catalogGrid.addEventListener('click', event => {
    const btn = event.target.closest('[data-perfume-id]'); if (!btn || btn.disabled) return;
    const perfume = state.perfumes.find(item => item.id === btn.dataset.perfumeId); if (perfume) openEditorForPerfume(perfume);
  });

  els.floatingOrderBtn.addEventListener('click', openCart);
  els.closeCartBtn.addEventListener('click', closeCart);
  els.cartBackdrop.addEventListener('click', closeCart);

  els.cartItems.addEventListener('change', event => {
    const select = event.target.closest('[data-s35-destination]');
    if (!select) return;
    void s35ChangeDestination(select.dataset.s35Destination, select.value, select);
  });

  els.cartItems.addEventListener('click', event => {
    const editBtn = event.target.closest('[data-edit-item]');
    if (editBtn) {
      const item = state.orderItems.find(x => x.item_id === editBtn.dataset.editItem); if (!item) return;
      const perfume = state.perfumes.find(x => x.id === item.perfume_id) || {
        id: item.perfume_id,
        name: item.perfume_name,
        designer: item.designer,
        category: item.category,
        image_url: item.image_url
      };
      openEditorForPerfume(perfume, {
        quantity: item.quantity,
        samples: item.sample_quantity,
        note: item.customer_note,
        presentation: item.presentation || null,
        item
      }); return;
    }
    const duplicateBtn = event.target.closest('[data-duplicate-item]');
    if (duplicateBtn) {
      const item = state.orderItems.find(x => x.item_id === duplicateBtn.dataset.duplicateItem); if (!item) return;
      const perfume = state.perfumes.find(x => x.id === item.perfume_id) || {
        id: item.perfume_id,
        name: item.perfume_name,
        designer: item.designer,
        category: item.category,
        image_url: item.image_url
      };
      openEditorForPerfume(perfume, {
        quantity: 1,
        samples: 0,
        note: '',
        presentation: item.presentation || null
      }); return;
    }
    const deleteBtn = event.target.closest('[data-delete-item]'); if (deleteBtn) deleteItem(deleteBtn.dataset.deleteItem);
  });

  els.closeEditorBtn.addEventListener('click', closeEditor);
  els.editorModal.addEventListener('click', event => { if (event.target === els.editorModal) closeEditor(); });
  els.itemEditorForm.addEventListener('click', event => {
    const btn = event.target.closest('[data-step]'); if (!btn) return;
    const input = btn.dataset.step === 'samples' ? els.itemSamples : els.itemQuantity;
    const min = btn.dataset.step === 'samples' ? 0 : 1;
    input.value = Math.max(min, (Number.parseInt(input.value, 10) || min) + Number(btn.dataset.delta || 0));
  });
  els.itemEditorForm.addEventListener('submit', async event => {
    event.preventDefault(); els.saveItemBtn.disabled = true; setLoading(true, state.editorMode === 'edit' ? 'Guardando cambios…' : 'Agregando al pedido…');
    try { await saveEditorItem(); }
    catch (error) { toast(error.message || 'No se pudo guardar el producto.', true); }
    finally { setLoading(false); els.saveItemBtn.disabled = false; }
  });

  els.confirmOrderBtn.addEventListener('click', openConfirmModal);
  els.cancelConfirmBtn.addEventListener('click', closeConfirmModal);
  els.confirmModal.addEventListener('click', event => { if (event.target === els.confirmModal) closeConfirmModal(); });
  els.confirmAcknowledge.addEventListener('change', () => { els.finalConfirmBtn.disabled = !els.confirmAcknowledge.checked; });
  els.finalConfirmBtn.addEventListener('click', confirmOrder);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!els.successModal.hidden) closeSuccessModal();
    else if (!els.historyDetailModal.hidden) closeHistoryDetail();
    else if (!els.confirmModal.hidden) closeConfirmModal();
    else if (!els.editorModal.hidden) closeEditor();
    else if (!els.historySheet.hidden) closeHistory();
    else if (!els.cartSheet.hidden) closeCart();
  });

  initializeSession();
})();
