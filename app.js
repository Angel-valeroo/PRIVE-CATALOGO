const state = {
  perfumes: [], query: "", designer: "", family: "", category: "",
  tags: new Set(), selectedPerfume: null,
  codeMatchIds: [], codeLookupQuery: "", codeLookupPending: false,
  monthlyTop: [], newArrivals: [], topScope: "Todos", bannerIndex: 0,
  advisor: { step: 0, answers: { category: "", age: "", occasion: "", profile: "", intensity: "", climate: "" }, resultReturnActive: false }
};

const IMAGE_BASE_PATH = "IMAGES";
const PUBLIC_SUPABASE_URL = "https://uqjrotqqquorsagwiara.supabase.co";
const PUBLIC_SUPABASE_KEY = "sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP";
const IMAGE_EXTENSIONS = ["webp", "avif", "jpg", "jpeg", "png"];
const MIN_RECOMMENDATION_SCORE = 62;
const CORE_DATA_VERSION = "production-bundle-v71-s25";
const IS_MOBILE_CATALOG = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.matchMedia("(pointer: coarse)").matches;
const CATALOG_BATCH_SIZE = IS_MOBILE_CATALOG ? 32 : 40;
const CATALOG_INITIAL_BATCH_SIZE = CATALOG_BATCH_SIZE;
const CATALOG_IMAGE_CACHE_LIMIT = IS_MOBILE_CATALOG ? 28 : 180;
const CATALOG_IMAGE_RELEASE_DISTANCE = IS_MOBILE_CATALOG ? 2 : 11;
const CATALOG_IMAGE_ROOT_MARGIN = IS_MOBILE_CATALOG ? "350px 0px" : "600px 0px";
const CATALOG_IMAGE_CONCURRENCY = IS_MOBILE_CATALOG ? 3 : 4;
const CATALOG_IDLE_DELAY = IS_MOBILE_CATALOG ? 250 : 500;

const DISCOVERY_GROUPS = [
  { label: "Género", type: "category", featured: true, values: ["Caballero", "Dama", "Unisex"] },
  { label: "Ocasión", values: ["Día", "Noche", "Diario", "Oficina", "Cita", "Fiesta", "Evento", "Playa", "Gimnasio", "Escuela", "Viaje"] },
  { label: "Clima", values: ["Calor", "Templado", "Frío"] },
  { label: "Estación", values: ["Primavera", "Verano", "Otoño", "Invierno"] },
  { label: "Perfil aromático", values: ["Fresco", "Acuático", "Dulce", "Amaderado", "Aromático", "Cítrico", "Afrutado", "Floral", "Especiado"] }
];

const TAG_ICONS = {
  Caballero: "■", Dama: "◆", Unisex: "●",
  Día: "☀️", Noche: "🌙", Diario: "📅", Oficina: "☕", Cita: "❤️", Fiesta: "🎉", Evento: "🎆",
  Playa: "🌴", Gimnasio: "🏋️", Escuela: "📚", Viaje: "✈️",
  Casual: "👕", Profesional: "💼", Vacaciones: "🏖️", Deportivo: "🏃", Especial: "✨", Formal: "🎩", Romántico: "💞", Social: "🥂",
  Calor: "🔥", Templado: "☁️", Frío: "❄️",
  Primavera: "🌸", Verano: "☀️", Otoño: "🍁", Invierno: "☃️",
  Fresco: "🍃", Acuático: "🌊", Dulce: "🍬", Amaderado: "🪵", Aromático: "🌿",
  Cítrico: "🍊", Afrutado: "🍎", Floral: "🌸", Especiado: "🌶️"
};

const ADVISOR_FIELDS = [
  { key: "category", values: ["Caballero", "Dama", "Unisex"] },
  { key: "age", values: ["Menos de 20", "20–29", "30–44", "45+"] },
  { key: "occasion", values: ["Día", "Noche", "Diario", "Oficina", "Cita", "Fiesta", "Evento", "Playa", "Gimnasio", "Escuela", "Viaje"] },
  { key: "profile", values: ["Fresco", "Acuático", "Dulce", "Amaderado", "Aromático", "Cítrico", "Afrutado", "Floral", "Especiado"] },
  { key: "intensity", values: ["Sutil", "Equilibrado", "Intenso"] },
  { key: "climate", values: ["Calor", "Templado", "Frío"] }
];

const ADVISOR_WEIGHTS = { category: 24, age: 12, occasion: 20, profile: 20, intensity: 12, climate: 12 };
const ADVISOR_OPTION_ICONS = {
  Caballero: "🕴️", Dama: "🌹", Unisex: "⚖️",
  "Menos de 20": "✦", "20–29": "◒", "30–44": "◐", "45+": "◆",
  Sutil: "○", Equilibrado: "◐", Intenso: "●"
};
const $ = selector => document.querySelector(selector);

const elements = {
  catalog: $("#catalog"), template: $("#perfumeCardTemplate"), search: $("#search"), submitSearch: $("#submitSearch"),
  clearSearch: $("#clearSearch"), catalogSearchDock: $("#catalogSearchDock"), catalogSearch: $("#catalogSearch"), catalogSearchClear: $("#catalogSearchClear"), designerFilter: $("#designerFilter"), familyFilter: $("#familyFilter"),
  familyFilterField: $("#familyFilterField"), resetFilters: $("#resetFilters"),
  resultCount: $("#resultCount"), resultLabel: $("#resultLabel"), emptyState: $("#emptyState"),
  activeFilters: $("#activeFilters"), categoryFilters: [...document.querySelectorAll(".category-filter")],
  dialog: $("#perfumeDialog"), closeDialog: $("#closeDialog"), detailBackToAdvisor: $("#detailBackToAdvisor"),
  detailImage: $("#detailImage"), detailFallback: $("#detailFallback"), detailMonogram: $("#detailMonogram"),
  detailBottleStage: $(".detail-bottle-stage"), detailComposition: $(".detail-product-composition"),
  detailStageName: $("#detailStageName"), detailStageCode: $("#detailStageCode"),
  detailScrollCue: $(".detail-scroll-cue"),
  detailDesigner: $("#detailDesigner"), detailName: $("#detailName"), detailCode: $("#detailCode"),
  detailDescription: $("#detailDescription"), detailCategory: $("#detailCategory"), profileChips: $("#profileChips"), useSection: $("#useSection"),
  familySection: $("#familySection"), detailFamily: $("#detailFamily"), notesSection: $("#notesSection"),
  topNotesGroup: $("#topNotesGroup"), heartNotesGroup: $("#heartNotesGroup"), baseNotesGroup: $("#baseNotesGroup"),
  detailTopNotes: $("#detailTopNotes"), detailHeartNotes: $("#detailHeartNotes"), detailBaseNotes: $("#detailBaseNotes"),
  pendingData: $("#pendingData"), relatedPerfumes: $("#relatedPerfumes"), relatedSection: $("#relatedSection"),
  relatedReason: $("#relatedReason"), viewDesigner: $("#viewDesigner"),
  openAdvisor: $("#openAdvisor"), advisorDialog: $("#advisorDialog"), closeAdvisor: $("#closeAdvisor"),
  advisorProgressBar: $("#advisorProgressBar"), advisorProgressText: $("#advisorProgressText"),
  advisorSteps: $("#advisorSteps"), advisorResults: $("#advisorResults"),
  advisorRecommendations: $("#advisorRecommendations"), advisorNoMatch: $("#advisorNoMatch"),
  advisorResultsIntro: $("#advisorResultsIntro"), advisorBack: $("#advisorBack"),
  advisorSkip: $("#advisorSkip"), advisorNext: $("#advisorNext"), advisorRestart: $("#advisorRestart"),
  topSalesGrid: $("#topSalesGrid"), topSalesMonth: $("#topSalesMonth"), topSalesTabs: $("#topSalesTabs"),
  bannerTrack: $("#priveBannerTrack"), bannerDots: $("#priveBannerDots"), bannerPrev: $("#priveBannerPrev"), bannerNext: $("#priveBannerNext"), bannerViewport: $("#priveBannerViewport")
};


const detailImageBoundsCache = new Map();
let detailLayoutFrame = 0;
let detailOpenSequence = 0;
let catalogRenderToken = 0;
let catalogRenderedCount = 0;
let catalogObserver = null;
let catalogImageObserver = null;
let catalogBatchTimer = 0;
let catalogScrollIdleTimer = 0;
let catalogScrollBusy = false;
let lastCatalogScrollY = window.scrollY;
let lastCatalogScrollTime = performance.now();
let catalogImageActiveLoads = 0;
let catalogImageGeneration = 0;
let catalogImageSweepFrame = 0;
let catalogChunks = [];
let catalogChunkSweepFrame = 0;
let catalogPruning = false;
const catalogImageQueue = [];
const catalogImageQueued = new WeakSet();

function categoryFromCode(code) {
  const value = String(code || "").trim().toUpperCase();
  if (value.startsWith("DP") || value.startsWith("D")) return "dama";
  if (value.startsWith("UP") || value.startsWith("U")) return "unisex";
  return "caballero";
}

function applyDetailCategoryTheme(perfume) {
  const gender = String(perfume?.category || "Caballero").trim().toLowerCase() === "dama" ? "dama" : String(perfume?.category || "").trim().toLowerCase() === "unisex" ? "unisex" : "caballero";
  elements.dialog.classList.remove("detail-gender-caballero", "detail-gender-dama", "detail-gender-unisex");
  elements.dialog.classList.add(`detail-gender-${gender}`);
}

function alphaBoundsForImage(image) {
  const cacheKey = image.currentSrc || image.src;
  if (detailImageBoundsCache.has(cacheKey)) return detailImageBoundsCache.get(cacheKey);
  const canvas = document.createElement("canvas");
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!width || !height) return null;
  const maxSample = 720;
  const ratio = Math.min(1, maxSample / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let pixels;
  try { pixels = context.getImageData(0, 0, canvas.width, canvas.height).data; }
  catch (_) { return null; }
  let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = pixels[(y * canvas.width + x) * 4 + 3];
      if (alpha > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const bounds = maxX < minX || maxY < minY
    ? { x: 0, y: 0, width, height }
    : {
        x: minX / ratio,
        y: minY / ratio,
        width: (maxX - minX + 1) / ratio,
        height: (maxY - minY + 1) / ratio
      };
  detailImageBoundsCache.set(cacheKey, bounds);
  return bounds;
}

function layoutDetailBottle() {
  if (document.body.classList.contains("s32-public")) return;
  cancelAnimationFrame(detailLayoutFrame);
  detailLayoutFrame = requestAnimationFrame(() => {
    const image = elements.detailImage;
    const stage = elements.detailBottleStage;
    if (!image || !stage || image.hidden || !image.complete || !image.naturalWidth) return;
    const stageRect = stage.getBoundingClientRect();
    if (stageRect.width < 20 || stageRect.height < 20) return;
    const bounds = alphaBoundsForImage(image) || { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
    const safeWidth = stageRect.width * .88;
    const safeHeight = stageRect.height * .94;
    const scale = Math.min(safeWidth / bounds.width, safeHeight / bounds.height);
    const renderedWidth = image.naturalWidth * scale;
    const renderedHeight = image.naturalHeight * scale;
    const visibleCenterX = (bounds.x + bounds.width / 2) * scale;
    const visibleCenterY = (bounds.y + bounds.height / 2) * scale;
    image.style.width = `${renderedWidth.toFixed(2)}px`;
    image.style.height = `${renderedHeight.toFixed(2)}px`;
    image.style.left = `${(stageRect.width / 2 - visibleCenterX).toFixed(2)}px`;
    image.style.top = `${(stageRect.height / 2 - visibleCenterY).toFixed(2)}px`;
  });
}

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function initials(designer) {
  return String(designer || "PRIVÉ").split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase() || "P";
}
function asList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string" && value.trim()) return value.split(/[,·]/).map(item => item.trim()).filter(Boolean);
  return [];
}
function includesNormalized(list, value) {
  const wanted = normalize(value);
  return asList(list).some(item => normalize(item) === wanted);
}
function perfumeTags(perfume) {
  return [...new Set([...asList(perfume.contexts), ...asList(perfume.occasions), ...asList(perfume.climates), ...asList(perfume.seasons), ...asList(perfume.accords), ...asList(perfume.styleTags), ...asList(perfume.dayParts)])];
}
function searchableText(perfume) {
  return normalize([perfume.name, perfume.designer, perfume.family,
    ...asList(perfume.accords), ...asList(perfume.topNotes), ...asList(perfume.heartNotes),
    ...asList(perfume.baseNotes), ...perfumeTags(perfume)].join(" "));
}
function searchTokens(value) {
  return normalize(value).split(/\s+/).filter(Boolean);
}
function normalizedPerfumeCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function publicCodeQuery(value) {
  const compact = normalizedPerfumeCode(value);
  if (/^(?:CP|DP|UP)\d{4,7}$/.test(compact)) return compact;
  if (/^\d{4,7}$/.test(compact)) return compact;
  return "";
}
function looksLikePerfumeCode(value) {
  return Boolean(publicCodeQuery(value));
}
let codeLookupSerial = 0;
async function resolvePublicCodeSearch(value) {
  const code = publicCodeQuery(value);
  const serial = ++codeLookupSerial;
  if (!code) {
    state.codeLookupPending = false;
    state.codeLookupQuery = "";
    state.codeMatchIds = [];
    return;
  }

  state.codeLookupPending = true;
  state.codeLookupQuery = code;
  state.codeMatchIds = [];
  render();

  try {
    const response = await fetchWithTimeout(`${PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_public_perfume_id_by_code`, {
      method: "POST",
      headers: {
        apikey: PUBLIC_SUPABASE_KEY,
        Authorization: `Bearer ${PUBLIC_SUPABASE_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ p_code: code })
    }, 7000);
    if (!response.ok) throw new Error(`Búsqueda por clave respondió ${response.status}`);
    const rows = await response.json();
    if (serial !== codeLookupSerial || publicCodeQuery(state.query) !== code) return;
    state.codeMatchIds = [...new Set((rows || []).map(row => row?.perfume_id).filter(Boolean))];
  } catch (error) {
    if (serial === codeLookupSerial) state.codeMatchIds = [];
    console.warn("PRIVÉ: no se pudo resolver la clave pública.", error);
  } finally {
    if (serial === codeLookupSerial) {
      state.codeLookupPending = false;
      render();
    }
  }
}
function perfumeSearchScore(perfume, tokens) {
  if (!tokens.length) return 0;
  const name = normalize(perfume.name);
  const designer = normalize(perfume.designer);
  const haystack = searchableText(perfume);
  if (!tokens.every(token => haystack.includes(token))) return -1;
  let score = 0;
  for (const token of tokens) {
    if (name === token || designer === token) score += 12;
    else if (name.startsWith(token) || designer.startsWith(token)) score += 8;
    else if (name.includes(token)) score += 5;
    else if (designer.includes(token)) score += 4;
    else score += 1;
  }
  return score;
}
function filteredPerfumes() {
  const tokens = searchTokens(state.query);
  const selectedTags = [...state.tags].map(normalize);
  const codeQuery = looksLikePerfumeCode(state.query);
  return state.perfumes
    .filter(perfume => {
      const values = perfumeTags(perfume).map(normalize);
      const searchMatches = codeQuery
        ? (!state.codeLookupPending && state.codeMatchIds.includes(perfume.id))
        : perfumeSearchScore(perfume, tokens) >= 0;
      return (!state.category || perfume.category === state.category)
        && (!state.designer || perfume.designer === state.designer)
        && (!state.family || perfume.family === state.family)
        && selectedTags.every(tag => values.includes(tag))
        && searchMatches;
    })
    .sort((a, b) => {
      if (tokens.length) {
        const diff = perfumeSearchScore(b, tokens) - perfumeSearchScore(a, tokens);
        if (diff) return diff;
      }
      return String(a.designer || '').localeCompare(String(b.designer || ''), 'es') || String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
}
function loadImage(image, fallback, monogram, perfume, onSettled = null) {
  const candidates = window.PriveImages.candidates(perfume.image_url || perfume.imageUrl);
  if (perfume.code) {
    for (const ext of IMAGE_EXTENSIONS) {
      const path = `${IMAGE_BASE_PATH}/${encodeURIComponent(perfume.category)}/${encodeURIComponent(perfume.code)}.${ext}`;
      for (const url of window.PriveImages.candidates(path)) if (!candidates.includes(url)) candidates.push(url);
    }
  }
  let candidateIndex = 0;
  const requestId = `${perfume.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  image.dataset.requestId = requestId;
  monogram.textContent = initials(perfume.designer);
  image.alt = `${perfume.name} de ${perfume.designer}`;
  if (image !== elements.detailImage) image.fetchPriority = "low";
  image.hidden = false;
  image.classList.add("is-loading");
  fallback.hidden = false;

  const isCurrentRequest = () => image.dataset.requestId === requestId;
  let settled = false;
  let loadTimeout = 0;
  const clearAttemptTimer = () => clearTimeout(loadTimeout);
  const settle = success => {
    if (settled) return;
    settled = true;
    clearAttemptTimer();
    if (isCurrentRequest()) image._cancelCatalogLoad = null;
    if (typeof onSettled === "function") onSettled(success);
  };
  const revealCurrentImage = async () => {
    if (!isCurrentRequest() || settled) return;
    clearAttemptTimer();
    // En tarjetas evitamos decodificaciones masivas simultáneas. Safari puede
    // recargar la pestaña cuando muchas imágenes se decodifican al hacer scroll rápido.
    if (image === elements.detailImage) {
      try { if (typeof image.decode === "function") await image.decode(); } catch (_) { /* onload ya confirmó el recurso */ }
      if (!isCurrentRequest() || settled) return;
    }
    image.classList.remove("is-loading");
    fallback.hidden = true;
    settle(true);
    if (image === elements.detailImage) {
      const revealSequence = detailOpenSequence;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (revealSequence !== detailOpenSequence || !elements.dialog.open) return;
        forceDetailScrollToTop();
        layoutDetailBottle();
        requestAnimationFrame(() => {
          if (revealSequence !== detailOpenSequence || !elements.dialog.open) return;
          forceDetailScrollToTop();
          layoutDetailBottle();
          elements.dialog.classList.remove("detail-switching", "detail-resetting-scroll");
        });
      }));
    }
  };
  const tryNextExtension = () => {
    if (!isCurrentRequest() || settled) return;
    clearAttemptTimer();
    if (candidateIndex >= candidates.length) {
      image.onload = image.onerror = null;
      image.removeAttribute("src");
      image.hidden = true;
      image.classList.remove("is-loading");
      fallback.hidden = false;
      settle(false);
      return;
    }
    image.src = candidates[candidateIndex++];
    // A slow resource must not hold the queue forever or prevent trying its fallback.
    loadTimeout = window.setTimeout(tryNextExtension, 20000);
  };
  image.onload = revealCurrentImage;
  image.onerror = tryNextExtension;
  image._cancelCatalogLoad = () => {
    if (!isCurrentRequest() || settled) return;
    image.onload = image.onerror = null;
    image.removeAttribute("src");
    image.hidden = true;
    fallback.hidden = false;
    settle(false);
  };
  tryNextExtension();
}
// S32: detail photos are independent of the catalog queue and scroll animations.
function loadS32DetailImage(perfume, sequence) {
  const image = elements.detailImage, fallback = elements.detailFallback;
  const status = document.getElementById("detailImageStatus");
  const stage = elements.detailBottleStage;
  const urls = window.PriveImages.candidates(perfume.image_url || perfume.imageUrl);
  if (perfume.code) for (const ext of IMAGE_EXTENSIONS) {
    const path = `${IMAGE_BASE_PATH}/${encodeURIComponent(perfume.category)}/${encodeURIComponent(perfume.code)}.${ext}`;
    for (const url of window.PriveImages.candidates(path)) if (!urls.includes(url)) urls.push(url);
  }
  let timer, attempt = 0, done = false;
  const active = () => !done && sequence === detailOpenSequence;
  const clean = () => { clearTimeout(timer); image.onload = image.onerror = null; };
  image.alt = `${perfume.name} de ${perfume.designer}`;
  image.loading = "eager"; image.fetchPriority = "high";
  image.classList.remove("s32-image-ready"); image.classList.add("is-loading");
  image.hidden = false; fallback.hidden = false;
  stage.classList.remove("s32-bottle-ready");
  stage.style.removeProperty("--s32-bottle-mask");
  elements.detailMonogram.textContent = initials(perfume.designer);
  status.textContent = "Cargando imagen…";
  elements.dialog.classList.remove("detail-switching");
  const finish = success => {
    if (!active()) return;
    done = true; clean(); image._cancelCatalogLoad = null;
    image.classList.remove("is-loading"); image.hidden = !success;
    fallback.hidden = success;
    if (success) {
      stage.style.setProperty("--s32-bottle-mask", `url(${JSON.stringify(image.currentSrc || image.src)})`);
      image.classList.add("s32-image-ready"); stage.classList.add("s32-bottle-ready");
      status.textContent = "";
    } else { image.removeAttribute("src"); status.textContent = "Imagen no disponible"; }
  };
  const next = () => {
    if (!active()) return;
    clean();
    if (attempt >= urls.length) { finish(false); return; }
    const url = urls[attempt++], currentAttempt = attempt;
    const current = () => active() && attempt === currentAttempt;
    image.onload = () => { if (current() && image.naturalWidth > 0) finish(true); };
    image.onerror = () => { if (current()) next(); };
    timer = setTimeout(() => { if (current()) next(); }, 9000);
    image.src = url;
    if (image.complete && image.naturalWidth > 0) queueMicrotask(() => {
      if (current() && image.complete && image.naturalWidth > 0) finish(true);
    });
  };
  image._cancelCatalogLoad = () => { done = true; clean(); image._cancelCatalogLoad = null; };
  next();
}

function unloadCatalogImage(image) {
  if (!image || image === elements.detailImage) return;
  // Nunca cancelar una petición activa. Antes se liberaban imágenes con
  // dataset.loaded=true aunque todavía estuvieran descargándose; al borrar
  // sus handlers, la cola nunca recibía el callback y perdía capacidad.
  if (image.dataset.loadState === "loading" || image.dataset.loadState === "queued") return;
  catalogImageQueued.delete(image);
  image.dataset.requestId = `unloaded-${Date.now()}`;
  image.onload = null;
  image.onerror = null;
  image.removeAttribute("src");
  image.classList.add("is-loading");
  image.hidden = false;
  const card = image.closest(".perfume-card");
  const fallback = card?.querySelector(".image-fallback");
  if (fallback) fallback.hidden = false;
  image.dataset.loaded = "false";
  image.dataset.loadState = "idle";
}

function imageDistanceFromViewport(image) {
  const rect = image.getBoundingClientRect();
  const viewportHeight = Math.max(window.innerHeight, 1);
  if (rect.bottom < 0) return Math.abs(rect.bottom);
  if (rect.top > viewportHeight) return rect.top - viewportHeight;
  return 0;
}

function pumpCatalogImageQueue() {
  if (catalogPruning || document.body.dataset.s32View !== "catalog") return;
  if (IS_MOBILE_CATALOG) {
    // Drop obsolete queued loads before decoding distant images during a fling.
    for (let i = catalogImageQueue.length - 1; i >= 0; i--) {
      const { image } = catalogImageQueue[i];
      if (!image.isConnected || imageDistanceFromViewport(image) > 900) {
        catalogImageQueue.splice(i, 1);
        catalogImageQueued.delete(image);
        image.dataset.loadState = "idle";
      }
    }
    // Keep visible cards loading even during momentum scrolling.
  }
  catalogImageQueue.sort((a, b) => imageDistanceFromViewport(a.image) - imageDistanceFromViewport(b.image));
  while (catalogImageActiveLoads < CATALOG_IMAGE_CONCURRENCY && catalogImageQueue.length) {
    const task = catalogImageQueue.shift();
    if (!task?.image?.isConnected || task.image.dataset.loadState !== "queued") {
      if (task?.image) catalogImageQueued.delete(task.image);
      continue;
    }
    const { image, card, perfume, generation } = task;
    if (IS_MOBILE_CATALOG && catalogScrollBusy && imageDistanceFromViewport(image) > 180) {
      catalogImageQueued.delete(image);
      image.dataset.loadState = "idle";
      continue;
    }
    catalogImageActiveLoads += 1;
    image.dataset.loaded = "true";
    image.dataset.loadState = "loading";
    loadImage(
      image,
      card.querySelector(".image-fallback"),
      card.querySelector(".monogram"),
      perfume,
      success => {
        catalogImageQueued.delete(image);
        image.dataset.loadState = success ? "loaded" : "failed";
        if (!success) {
          image.dataset.loaded = "false";
          image.dataset.failedAt = String(Date.now());
          const failures = Number(image.dataset.loadFailures || 0) + 1;
          image.dataset.loadFailures = String(failures);
          if (failures <= 1 && generation === catalogImageGeneration) {
            window.setTimeout(() => {
              if (image.isConnected && generation === catalogImageGeneration && imageDistanceFromViewport(image) < 350) queueCatalogImage(image);
            }, failures * 5000 + 100);
          }
        } else image.dataset.loadFailures = "0";
        if (generation === catalogImageGeneration) {
          catalogImageActiveLoads = Math.max(0, catalogImageActiveLoads - 1);
          if (success && !catalogScrollBusy && !catalogPruning) releaseFarCatalogImages();
          pumpCatalogImageQueue();
        }
      }
    );
  }
}

function queueCatalogImage(image) {
  if (document.body.dataset.s32View !== "catalog" || !image?.getBoundingClientRect().width) return;
  if (!image || image.dataset.loadState === "loaded" || image.dataset.loadState === "loading" || image.dataset.loadState === "queued" || catalogImageQueued.has(image)) return;
  if (image.dataset.loadState === "failed" && Date.now() - Number(image.dataset.failedAt || 0) < Math.min(30000, Number(image.dataset.loadFailures || 1) * 5000)) return;
  const card = image.closest(".perfume-card");
  const perfumeId = card?.dataset.perfumeId;
  const perfume = state.perfumes.find(item => item.id === perfumeId);
  if (!card || !perfume) return;
  catalogImageQueued.add(image);
  image.dataset.loadState = "queued";
  catalogImageQueue.push({ image, card, perfume, generation: catalogImageGeneration });
  pumpCatalogImageQueue();
}


function queueNearbyCatalogImages() {
  cancelAnimationFrame(catalogImageSweepFrame);
  catalogImageSweepFrame = requestAnimationFrame(() => {
    if (document.body.dataset.s32View !== "catalog") return;
    const preloadDistance = IS_MOBILE_CATALOG ? (catalogScrollBusy ? 180 : 350) : 600;
    const viewportHeight = Math.max(window.innerHeight, 1);
    const candidates = [...elements.catalog.querySelectorAll('.perfume-image[data-load-state="idle"], .perfume-image[data-load-state="failed"]')]
      .filter(image => {
        const rect = image.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom >= -preloadDistance && rect.top <= viewportHeight + preloadDistance;
      })
      .sort((a, b) => imageDistanceFromViewport(a) - imageDistanceFromViewport(b));
    candidates.forEach(queueCatalogImage);
  });
}

function ensureCatalogImageObserver() {
  if (catalogImageObserver || typeof IntersectionObserver === "undefined") return;
  catalogImageObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) queueCatalogImage(entry.target);
    }
  }, { root: null, rootMargin: CATALOG_IMAGE_ROOT_MARGIN, threshold: 0.01 });
}

function releaseFarCatalogImages() {
  const loaded = [...elements.catalog.querySelectorAll('.perfume-image[data-load-state="loaded"]')];
  if (loaded.length <= CATALOG_IMAGE_CACHE_LIMIT) return;
  const viewportHeight = Math.max(window.innerHeight, 1);
  const releaseDistance = viewportHeight * CATALOG_IMAGE_RELEASE_DISTANCE;
  const candidates = loaded
    .map(image => {
      const rect = image.getBoundingClientRect();
      const distance = rect.bottom < 0 ? Math.abs(rect.bottom) : rect.top > viewportHeight ? rect.top - viewportHeight : 0;
      return { image, distance };
    })
    .filter(item => item.distance > releaseDistance)
    .sort((a, b) => b.distance - a.distance);
  const excess = Math.max(0, loaded.length - CATALOG_IMAGE_CACHE_LIMIT);
  candidates.slice(0, excess).forEach(({ image }) => unloadCatalogImage(image));
}

function configureImage(card, perfume) {
  const image = card.querySelector(".perfume-image");
  const fallback = card.querySelector(".image-fallback");
  const monogram = card.querySelector(".monogram");
  image.removeAttribute("src");
  // IntersectionObserver ya controla la carga; el lazy nativo puede posponerla
  // demasiado cuando el usuario desplaza el catálogo con rapidez.
  image.loading = "eager";
  image.decoding = "async";
  image.fetchPriority = "low";
  image.dataset.loaded = "false";
  image.dataset.loadState = "idle";
  monogram.textContent = initials(perfume.designer);
  fallback.hidden = false;
  ensureCatalogImageObserver();
  if (catalogImageObserver) catalogImageObserver.observe(image);
  else loadImage(image, fallback, monogram, perfume);
}
function scrollToCatalog(behavior = "smooth") {
  if(window.PriveS32) { window.PriveS32.go("catalog", {keepFilters:true}); return; }
  $("#catalogo").scrollIntoView({ behavior, block: "start" });
}
function setFilter(type, value, shouldScroll = true) {
  state[type] = value || "";
  if (type === "designer") elements.designerFilter.value = state.designer;
  if (type === "family") elements.familyFilter.value = state.family;
  closePerfume(false); render(); if (shouldScroll) scrollToCatalog();
}
function toggleTag(tag, shouldScroll = true) {
  if (state.tags.has(tag)) state.tags.delete(tag); else state.tags.add(tag);
  closePerfume(false); render(); if (shouldScroll) scrollToCatalog();
}
function createFilterChip(label, removeAction) {
  const chip = document.createElement("button");
  chip.className = "filter-chip"; chip.type = "button";
  chip.innerHTML = `<span>${label}</span><b aria-hidden="true">×</b>`;
  chip.setAttribute("aria-label", `Quitar filtro ${label}`); chip.addEventListener("click", removeAction);
  return chip;
}
function renderActiveFilters() {
  const chips = [];
  if (state.category) chips.push(createFilterChip(state.category, () => setFilter("category", "", false)));
  if (state.designer) chips.push(createFilterChip(state.designer, () => setFilter("designer", "", false)));
  if (state.family) chips.push(createFilterChip(state.family, () => setFilter("family", "", false)));
  [...state.tags].forEach(tag => chips.push(createFilterChip(tag, () => toggleTag(tag, false))));
  elements.activeFilters.replaceChildren(...chips); elements.activeFilters.hidden = chips.length === 0;
}

function profileValues(perfume) {
  return [...new Set([...asList(perfume.contexts), ...asList(perfume.climates), ...asList(perfume.seasons), ...asList(perfume.accords), ...asList(perfume.styleTags)])].slice(0, 12);
}
function similarityScore(reference, candidate) {
  if (reference.id === candidate.id) return -1;
  let score = 0;
  if (reference.family && reference.family === candidate.family) score += 8;
  const shared = (field, weight) => asList(reference[field]).filter(item => asList(candidate[field]).includes(item)).length * weight;
  score += shared("accords", 3) + shared("contexts", 3) + shared("climates", 2) + shared("occasions", 2) + shared("styleTags", 2) + shared("dayParts", 1) + shared("seasons", 1);
  if (reference.intensity && reference.intensity === candidate.intensity) score += 2;
  if (reference.designer === candidate.designer) score += 1;
  return score;
}
function recommendationsFor(perfume) {
  const scored = state.perfumes.map(item => ({ item, score: similarityScore(perfume, item) }))
    .filter(entry => entry.score > 0).sort((a,b) => b.score-a.score || a.item.name.localeCompare(b.item.name,"es"));
  if (scored.length) return { items: scored.slice(0,4).map(entry => entry.item), reason: "Basado en ocasión, clima y perfil olfativo" };
  const sameDesigner = state.perfumes.filter(item => item.designer === perfume.designer && item.id !== perfume.id).slice(0,4);
  if (sameDesigner.length) return { items: sameDesigner, reason: "Más opciones del mismo diseñador" };
  return { items: state.perfumes.filter(item => item.id !== perfume.id).slice(0,4), reason: "Otras fragancias de la colección" };
}
function createRelatedButton(perfume) {
  const button = document.createElement("button"); button.className = "related-card"; button.type = "button";
  const stage = document.createElement("span"); stage.className = "s32-related-stage";
  const img = document.createElement("img"); img.alt = perfume.name; img.loading = "lazy";
  const fallback = document.createElement("span"); fallback.className = "s32-related-fallback"; fallback.hidden = true; fallback.textContent = "Imagen no disponible";
  stage.append(img, fallback); button.append(stage);
  const url = perfume.image_url || perfume.imageUrl;
  if (url) window.PriveImages.bind(img, url, () => { img.hidden = true; fallback.hidden = false; });
  else { img.hidden = true; fallback.hidden = false; }
  const name = document.createElement("strong"); name.textContent = perfume.name;
  const designer = document.createElement("small"); designer.textContent = perfume.designer;
  button.append(name, designer);
  const tag=document.createElement("em");tag.className="s32-gender";tag.textContent=perfume.category||"";tag.dataset.gender=perfume.category||"";button.append(tag);
  button.addEventListener("click", () => openPerfume(perfume, true, { fromAdvisorResults: state.advisor.resultReturnActive })); return button;
}
function notePhoto(name) {
  const tile = window.PriveNoteArt?.[normalize(name)];
  if (!tile) return null;
  const art = document.createElement("span");
  art.className = "s32-note-photo";
  art.setAttribute("aria-hidden", "true");
  art.style.backgroundImage = `url('/assets/s32-note-atlas-${tile[0]}.webp')`;
  art.style.backgroundPosition = `${tile[1]*25}% ${tile[2]*25}%`;
  return art;
}
function renderFamilyArt(family) {
  const art = elements.detailFamily.querySelector(".s32-family-photo");
  const names = [];
  const patterns = [
    [/cuero/, "Cuero"], [/ambar/, "Ámbar"], [/vainilla/, "Vainilla"],
    [/gourmand/, "Notas dulces"], [/fougere/, "Lavanda"], [/chipre/, "Musgo de roble"],
    [/amaderad/, "Notas amaderadas"], [/almizcl/, "Almizcle"], [/aromatic/, "Notas aromáticas"],
    [/floral/, "Notas florales"], [/frutal/, "Notas afrutadas"], [/acuatic/, "Notas acuáticas"],
    [/citric/, "Cítricos"], [/verde/, "Notas verdes"], [/especiad/, "Notas especiadas"],
    [/aldehidic/, "Notas aldehídicas"], [/fresca/, "Notas frescas"]
  ];
  for(const [pattern, name] of patterns) if(pattern.test(normalize(family))) names.push(name);
  const photos = names.map(notePhoto).filter(Boolean);
  art.replaceChildren(...photos);
  art.dataset.count = photos.length;
  art.hidden = photos.length === 0;
  elements.detailFamily.classList.toggle("s32-no-family-art", !photos.length);
}
function renderNoteGroup(group, output, notes) {
  const list = asList(notes); group.hidden = list.length === 0;
  output.replaceChildren(...list.map(note => {
    const li = document.createElement("li");
    const art = notePhoto(note);
    if(art) li.append(art); else li.classList.add("s32-note-text-only");
    const label = document.createElement("span"); label.textContent = note; li.append(label);
    return li;
  }));
  return list.length > 0;
}
function createProfileChip(value) {
  const button = document.createElement("button"); button.type = "button"; button.className = "profile-chip";
  button.innerHTML = `<span aria-hidden="true">${TAG_ICONS[value] || "•"}</span>${value}`;
  button.addEventListener("click", () => toggleTag(value)); return button;
}

let detailCueTimer = null;

function resetDetailScrollCue() {
  clearTimeout(detailCueTimer);
  elements.dialog.classList.remove("detail-cue-nudge", "detail-cue-dismissed");
  detailCueTimer = setTimeout(() => {
    if (elements.dialog.open && elements.dialog.scrollTop < 8) {
      elements.dialog.classList.add("detail-cue-nudge");
    }
  }, 3000);
}

function updateDetailScrollProgress() {
  const viewport = Math.max(1, elements.dialog.clientHeight);
  const maxDistance = Math.max(320, Math.min(760, viewport * 0.78));
  const progress = Math.max(0, Math.min(1, elements.dialog.scrollTop / maxDistance));
  elements.dialog.style.setProperty("--detail-progress", progress.toFixed(3));
  elements.dialog.classList.toggle("detail-is-discovering", progress > 0.08);
  elements.dialog.classList.toggle("detail-is-reading", progress > 0.62);
  if (elements.dialog.scrollTop > 10) {
    clearTimeout(detailCueTimer);
    elements.dialog.classList.add("detail-cue-dismissed");
    elements.dialog.classList.remove("detail-cue-nudge");
  }
}

function forceDetailScrollToTop() {
  if (!elements.dialog) return;
  elements.dialog.classList.add("detail-resetting-scroll");
  elements.dialog.scrollTo({ top: 0, left: 0, behavior: "auto" });
  elements.dialog.scrollTop = 0;
}

function stabilizeDetailOpening(sequence) {
  const settle = (remaining) => {
    if (sequence !== detailOpenSequence || !elements.dialog.open) return;
    forceDetailScrollToTop();
    updateDetailScrollProgress();
    layoutDetailBottle();
    if (remaining > 0) {
      requestAnimationFrame(() => settle(remaining - 1));
    } else {
      elements.dialog.classList.remove("detail-resetting-scroll");
    }
  };
  requestAnimationFrame(() => settle(3));
}

function resetDetailRenderState() {
  cancelAnimationFrame(detailLayoutFrame);
  const image = elements.detailImage;
  if (image) {
    image._cancelCatalogLoad?.();
    image.dataset.requestId = "";
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    image.style.removeProperty("width");
    image.style.removeProperty("height");
    image.style.removeProperty("left");
    image.style.removeProperty("top");
    image.classList.add("is-loading");
  }
  forceDetailScrollToTop();
  elements.dialog.style.setProperty("--detail-progress", "0");
  elements.dialog.classList.remove("detail-is-discovering", "detail-is-reading", "detail-cue-dismissed", "detail-cue-nudge");
  elements.dialog.classList.add("detail-switching");
}

function openPerfume(perfume, updateHash = true, options = {}) {
  if (!perfume) return;
  setAdvisorResultReturnActive(Boolean(options.fromAdvisorResults));
  const openingSequence = ++detailOpenSequence;
  resetDetailRenderState();
  state.selectedPerfume = perfume;
  elements.detailDesigner.textContent = perfume.designer; elements.detailName.textContent = perfume.name;
  elements.detailCode.textContent = "";
  elements.detailStageName.textContent = perfume.name;
  elements.detailStageCode.textContent = "";
  applyDetailCategoryTheme(perfume);
  const detailOutOfStock = perfume.availability_status === "out_of_stock";
  elements.dialog.classList.toggle("is-out-of-stock", detailOutOfStock);
  const detailStockOverlay = document.getElementById("detailStockOverlay");
  if (detailStockOverlay) detailStockOverlay.hidden = !detailOutOfStock;
  elements.detailCategory.dataset.gender = perfume.category || "";
  elements.detailCategory.textContent = detailOutOfStock
    ? `${perfume.category || "PRIVÉ"} · Agotado`
    : perfume.category || "PRIVÉ";
  elements.detailDescription.textContent = perfume.description || "Una fragancia de la colección PRIVÉ. Su información olfativa se incorporará progresivamente a la base de datos.";

  const chips = profileValues(perfume).map(createProfileChip);
  elements.profileChips.replaceChildren(...chips); elements.profileChips.hidden = chips.length === 0; elements.useSection.hidden = chips.length === 0;
  elements.familySection.hidden = !perfume.family;
  document.getElementById("detailFamilyName").textContent = perfume.family || "";
  renderFamilyArt(perfume.family);
  elements.detailFamily.onclick = perfume.family ? () => setFilter("family", perfume.family) : null;
  const hasNotes = [
    renderNoteGroup(elements.topNotesGroup,elements.detailTopNotes,perfume.topNotes),
    renderNoteGroup(elements.heartNotesGroup,elements.detailHeartNotes,perfume.heartNotes),
    renderNoteGroup(elements.baseNotesGroup,elements.detailBaseNotes,perfume.baseNotes)
  ].some(Boolean);
  elements.notesSection.hidden = !hasNotes;
  elements.pendingData.hidden = Boolean(perfume.family || hasNotes || chips.length || perfume.description);
  const related = recommendationsFor(perfume);
  elements.relatedPerfumes.replaceChildren(...related.items.map(createRelatedButton)); elements.relatedReason.textContent = related.reason;
  elements.relatedSection.hidden = related.items.length === 0;
  elements.viewDesigner.onclick = () => setFilter("designer", perfume.designer);
  elements.detailDesigner.onclick = () => setFilter("designer", perfume.designer);
  if (!elements.dialog.open) elements.dialog.showModal();
  loadS32DetailImage(perfume, openingSequence);
  window.PriveS32?.setTab(options.fromAdvisorResults ? "advisor" : document.body.dataset.s32View || "home");
  forceDetailScrollToTop();
  resetDetailScrollCue();
  stabilizeDetailOpening(openingSequence);
  document.body.classList.add("dialog-open");
  scheduleCatalogSearchDockUpdate();
  if (updateHash) history.pushState({ perfume: perfume.id }, "", `#perfume=${encodeURIComponent(perfume.id)}`);
}
function closePerfume(updateHash = true, options = {}) {
  detailOpenSequence += 1;
  elements.detailImage?._cancelCatalogLoad?.();
  clearTimeout(detailCueTimer);
  state.selectedPerfume = null;
  elements.dialog.classList.remove("detail-resetting-scroll", "detail-switching");
  if (elements.dialog.open) elements.dialog.close();
  if (!options.preserveAdvisorReturn) setAdvisorResultReturnActive(false);
  if (!elements.advisorDialog.open) document.body.classList.remove("dialog-open");
  scheduleCatalogSearchDockUpdate();
  // showModal()/close() puede restaurar foco y viewport un frame después, sobre todo
  // en Safari. Revalidamos cuando el navegador ya terminó esa restauración.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    updateCatalogSearchVisualViewport();
    scheduleCatalogSearchDockUpdate();
  }));
  if (updateHash && requestedPerfumeId()) {
    const url = new URL(location.href); url.searchParams.delete("perfume"); url.searchParams.delete("from"); url.hash="";
    history.pushState({}, "", url.pathname + url.search);
  }
}
window.PriveCatalogAPI = {
  getPerfumeById: id => state.perfumes.find(perfume => String(perfume.id) === String(id)) || null,
  openPerfume: perfume => openPerfume(perfume)
};
function createCatalogCard(perfume, index) {
  const card = elements.template.content.cloneNode(true);
  const article = card.querySelector(".perfume-card");
  const designer = card.querySelector(".designer");
  const openButtons = card.querySelectorAll(".card-open, .name-button, .details-link");
  designer.textContent = perfume.designer;
  designer.addEventListener("click", () => setFilter("designer", perfume.designer));
  card.querySelector(".perfume-name").textContent = perfume.name;
  card.querySelector(".product-code").textContent = "";
  article.dataset.perfumeId = perfume.id;
  const gender = card.querySelector(".s32-gender"); if(gender){gender.textContent=perfume.category||"";gender.dataset.gender=perfume.category||"";}
  article.style.setProperty("--card-index", Math.min(index, 18));
  const cardNumber = card.querySelector(".card-number");
  if (cardNumber) cardNumber.textContent = String(index + 1).padStart(2, "0");
  const isOutOfStock = perfume.availability_status === "out_of_stock";
  article.classList.toggle("is-out-of-stock", isOutOfStock);
  const stockBadge = card.querySelector(".stock-badge");
  if (stockBadge) stockBadge.hidden = !isOutOfStock;
  const meta = card.querySelector(".card-meta");
  const metaValues = [perfume.family, ...asList(perfume.contexts).slice(0,1), ...asList(perfume.accords).slice(0,1)].filter(Boolean);
  meta.textContent = metaValues.join(" · ");
  meta.hidden = metaValues.length === 0;
  openButtons.forEach(button => button.addEventListener("click", () => openPerfume(perfume)));
  configureImage(card, perfume);
  return card;
}

function disconnectCatalogObserver() {
  if (catalogObserver) catalogObserver.disconnect();
  catalogObserver = null;
}

function disconnectCatalogImages() {
  if (catalogImageObserver) catalogImageObserver.disconnect();
  catalogImageObserver = null;
  catalogImageGeneration += 1;
  for (const image of elements.catalog.querySelectorAll('.perfume-image')) image._cancelCatalogLoad?.();
  catalogImageQueue.length = 0;
  catalogImageActiveLoads = 0;
  cancelAnimationFrame(catalogImageSweepFrame);
  cancelAnimationFrame(catalogChunkSweepFrame);
}

// Keep the logical scroll height while dropping far-off card nodes on mobile.
// A chunk is re-created from the already-loaded catalog data when it approaches the viewport.
function mountCatalogChunk(chunk) {
  if (chunk.mounted) return;
  const fragment = document.createDocumentFragment();
  for (let i = chunk.start; i < chunk.end; i++) fragment.appendChild(createCatalogCard(chunk.results[i], i));
  chunk.node.style.minHeight = '';
  chunk.node.classList.remove('is-placeholder');
  chunk.node.replaceChildren(fragment);
  chunk.mounted = true;
}
function unmountCatalogChunk(chunk) {
  if (!chunk.mounted || chunk.node.contains(document.activeElement)) return;
  const height = chunk.node.getBoundingClientRect().height;
  if (height < 1) return;
  const images = [...chunk.node.querySelectorAll('.perfume-image')];
  chunk.node.style.minHeight = `${height}px`;
  chunk.node.classList.add('is-placeholder');
  chunk.node.replaceChildren();
  chunk.mounted = false;
  for (const image of images) {
    catalogImageObserver?.unobserve(image);
    catalogImageQueued.delete(image);
    image._cancelCatalogLoad?.();
    image.onload = image.onerror = null;
    image.removeAttribute('src');
  }
}
function updateCatalogChunks() {
  if (!IS_MOBILE_CATALOG || !catalogChunks.length) return;
  const h = Math.max(1, window.innerHeight);
  catalogPruning = true;
  try {
    for (const chunk of catalogChunks) {
      const rect = chunk.node.getBoundingClientRect();
      const distance = rect.bottom < 0 ? -rect.bottom : Math.max(0, rect.top - h);
      if (chunk.mounted && distance > 3*h) unmountCatalogChunk(chunk);
      else if (!chunk.mounted && distance < h && !catalogScrollBusy) mountCatalogChunk(chunk);
    }
    for (let i=catalogImageQueue.length-1;i>=0;i--) if (!catalogImageQueue[i].image.isConnected) catalogImageQueue.splice(i,1);
  } finally { catalogPruning = false; }
  queueNearbyCatalogImages();
  pumpCatalogImageQueue();
}
function scheduleCatalogChunkSweep() {
  if (!IS_MOBILE_CATALOG || catalogChunkSweepFrame) return;
  catalogChunkSweepFrame = requestAnimationFrame(() => { catalogChunkSweepFrame=0; updateCatalogChunks(); });
}

function scheduleCatalogBatch(results, token) {
  disconnectCatalogObserver();
  const sentinel = document.getElementById("catalogLoadSentinel");
  if (!sentinel || token !== catalogRenderToken || catalogRenderedCount >= results.length) return;
  let pending = false;
  const load = () => {
    if (pending || token !== catalogRenderToken || catalogRenderedCount >= results.length) return;
    pending = true;
    disconnectCatalogObserver();
    sentinel.querySelector("button").disabled = true;
    sentinel.querySelector(".catalog-load-status").textContent = "Cargando más perfumes…";
    sentinel.classList.add("is-loading");
    const run = () => {
      if (token !== catalogRenderToken) return;
      if (IS_MOBILE_CATALOG && catalogScrollBusy) {
        catalogBatchTimer = window.setTimeout(run, 150);
        return;
      }
      releaseFarCatalogImages();
      appendCatalogBatch(results, token, CATALOG_BATCH_SIZE);
    };
    catalogBatchTimer = window.setTimeout(run, 220);
  };
  sentinel.querySelector("button").onclick = load;
  if (typeof IntersectionObserver !== "undefined") {
    catalogObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, {rootMargin:"0px", threshold:0.01});
    catalogObserver.observe(sentinel);
  }
}

function appendCatalogBatch(results, token, requestedSize = CATALOG_BATCH_SIZE) {
  if (token !== catalogRenderToken) return;
  const end = Math.min(catalogRenderedCount + requestedSize, results.length);
  if (end > catalogRenderedCount) {
    if (IS_MOBILE_CATALOG) {
      const node = document.createElement('div');
      node.className = 'catalog-grid catalog-chunk';
      const chunk = {node, start:catalogRenderedCount, end, results, mounted:false};
      elements.catalog.appendChild(node);
      catalogChunks.push(chunk);
      mountCatalogChunk(chunk);
    } else {
      const fragment = document.createDocumentFragment();
      for (let i=catalogRenderedCount;i<end;i++) fragment.appendChild(createCatalogCard(results[i],i));
      elements.catalog.appendChild(fragment);
    }
  }
  catalogRenderedCount = end;
  scheduleCatalogChunkSweep();
  queueNearbyCatalogImages();
  updateCatalogSentinel(results.length);
  if (catalogRenderedCount < results.length) scheduleCatalogBatch(results, token);
}

function updateCatalogSentinel(total) {
  let sentinel = document.getElementById("catalogLoadSentinel");
  if (!sentinel) {
    sentinel = document.createElement("div");
    sentinel.id = "catalogLoadSentinel";
    sentinel.className = "catalog-load-sentinel";
    sentinel.innerHTML = '<span class="catalog-load-spinner" aria-hidden="true"></span><span class="catalog-load-status" role="status"></span><button type="button">Cargar más perfumes</button>';
    elements.catalog.insertAdjacentElement("afterend", sentinel);
  }
  sentinel.hidden = catalogRenderedCount >= total;
  sentinel.classList.remove("is-loading");
  sentinel.querySelector("button").disabled = false;
  sentinel.querySelector(".catalog-load-status").textContent = `Mostrando ${catalogRenderedCount} de ${total} fragancias`;
  sentinel.dataset.remaining = String(Math.max(0, total - catalogRenderedCount));
}

function render() {
  const results = filteredPerfumes();
  const token = ++catalogRenderToken;
  disconnectCatalogObserver();
  disconnectCatalogImages();
  clearTimeout(catalogBatchTimer);
  catalogRenderedCount = 0;
  catalogChunks = [];
  catalogChunkSweepFrame = 0;
  elements.catalog.classList.toggle('catalog-chunk-root', IS_MOBILE_CATALOG);
  elements.catalog.replaceChildren();
  appendCatalogBatch(results, token, CATALOG_INITIAL_BATCH_SIZE);
  elements.resultCount.textContent = results.length.toLocaleString("es-MX");
  elements.resultLabel.textContent = results.length === 1 ? "fragancia" : "fragancias";
  elements.emptyState.hidden = results.length !== 0 || state.codeLookupPending;
  if (state.codeLookupPending && results.length === 0) {
    const loading = document.createElement("p");
    loading.className = "catalog-code-loading";
    loading.textContent = "Buscando clave en PRIVÉ…";
    elements.catalog.appendChild(loading);
  }
  const sentinel = document.getElementById("catalogLoadSentinel");
  if (sentinel && results.length === 0) sentinel.hidden = true;
  elements.clearSearch.classList.toggle("visible", Boolean(state.query));
  elements.categoryFilters.forEach(button => {
    const active = button.dataset.category === state.category;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderActiveFilters();
}
function populateSelect(select, values) {
  values.forEach(value => { const option=document.createElement("option"); option.value=value; option.textContent=value; select.appendChild(option); });
}
function populateFilters() {
  const designers=[...new Set(state.perfumes.map(item=>item.designer).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  const families=[...new Set(state.perfumes.map(item=>item.family).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  populateSelect(elements.designerFilter,designers); populateSelect(elements.familyFilter,families);
  elements.familyFilterField.hidden=families.length===0;
}
function requestedPerfumeId() {
  const queryId = new URLSearchParams(location.search).get("perfume");
  if (queryId) return queryId;
  if (!location.hash.startsWith("#perfume=")) return "";
  try { return decodeURIComponent(location.hash.slice(9)); } catch (_) { return ""; }
}
function openFromHash() {
  const id = requestedPerfumeId();
  if (!id || !state.perfumes.length) return;
  const perfume = state.perfumes.find(item => String(item.id) === id || String(item.database_id) === id);
  if (perfume) {
    document.body.dataset.s32View = "catalog";
    const url = new URL(location.href);
    if (url.searchParams.has("perfume")) {
      url.searchParams.delete("perfume");
      url.hash = "perfume=" + encodeURIComponent(perfume.id);
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
    openPerfume(perfume, false);
  } else {
    const url = new URL(location.href);
    url.searchParams.delete("perfume");url.hash="";
    history.replaceState(history.state,"",url.pathname+url.search);
    const notice=document.createElement("p");
    notice.className="s32-link-notice";notice.setAttribute("role","status");
    notice.textContent="Esta fragancia ya no está disponible en el catálogo.";
    elements.catalog.before(notice);
  }
}

/* Asesor Inteligente */
function advisorAvailableValues(field) {
  const config = ADVISOR_FIELDS.find(item => item.key === field);
  // Las opciones del Asesor son parte de la interfaz y no deben desaparecer
  // por una carrera de carga de la Base Maestra. El motor decide después qué
  // tan bien coincide cada criterio con cada perfume.
  return config ? [...config.values] : [];
}
function renderAdvisorOptions() {
  document.querySelectorAll(".advisor-options").forEach(container => {
    const field = container.dataset.field;
    const values = advisorAvailableValues(field);
    const buttons = values.map(value => {
      const button = document.createElement("button");
      button.type = "button"; button.className = "advisor-option";
      button.dataset.value = value;
      button.setAttribute("aria-pressed", String(state.advisor.answers[field] === value));
      if (state.advisor.answers[field] === value) button.classList.add("is-selected");
      const detail = {
        category: {Caballero:"Explorar fragancias masculinas",Dama:"Explorar fragancias femeninas",Unisex:"Aromas para todos"},
        intensity: {Sutil:"Suave y discreto",Equilibrado:"Presencia moderada",Intenso:"Con carácter"},
        climate: {Calor:"Días cálidos",Templado:"Temperatura agradable",Frío:"Días fríos"}
      }[field]?.[value] || "";
      const artName = `${field}-${values.indexOf(value)+1}`;
      const photo = window.priveThemeArt?.(artName) || `/assets/advisor-v14/${artName}.webp`;
      button.innerHTML = `<span class="journey-option-art journey-photo" aria-hidden="true"><img src="${photo}" data-s33-art="${artName}" alt="" loading="lazy" decoding="async"></span><span class="journey-option-text"><strong>${value}</strong>${detail ? `<small>${detail}</small>` : ""}</span>`;

      button.addEventListener("click", () => {
        const selecting = state.advisor.answers[field] !== value;
        state.advisor.answers[field] = selecting ? value : "";
        if (selecting && (field === "category" || field === "climate")) {
          animateAdvisorThemeFromButton(button, field, value);
        } else {
          updateAdvisorAtmosphere();
        }
        renderAdvisorOptions();
        updateAdvisorNavigation();
      });
      return button;
    });
    container.replaceChildren(...buttons);
  });
}
function advisorThemeKey(value) {
  return normalize(value).replace(/\s+/g, "-");
}

function advisorThemeColor(field, value) {
  const key = `${field}-${advisorThemeKey(value)}`;
  return {
    "category-caballero": "#0d2742",
    "category-dama": "#671b34",
    "category-unisex": "#555b61",
    "climate-calor": "#7a3d10",
    "climate-templado": "#45504d",
    "climate-frio": "#123a5c"
  }[key] || "#171a1f";
}

const DEFAULT_BROWSER_THEME_COLOR = "#ffffff";
const ADVISOR_NEUTRAL_COLOR = "#ffffff";
const ADVISOR_THEME_DURATION = 1680;
let advisorThemeAnimation = null;
let advisorThemePending = null;
let currentAdvisorBrowserColor = ADVISOR_NEUTRAL_COLOR;

function forceBrowserThemeMeta(color) {
  const existing = document.querySelector('meta[name="theme-color"]');
  if (!existing) return;
  const value = String(color || DEFAULT_BROWSER_THEME_COLOR).trim();
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  let resolved = value;
  if (match) {
    const raw = match[1];
    const r = parseInt(raw.slice(0,2),16);
    const g = parseInt(raw.slice(2,4),16);
    const b = parseInt(raw.slice(4,6),16);
    resolved = `rgb(${r}, ${g}, ${b})`;
  }
  // Algunos Safari mantienen en caché el primer theme-color. Reinsertar el nodo
  // al confirmar el tema fuerza una nueva lectura sin alterar la transición visual.
  const replacement = existing.cloneNode(false);
  replacement.setAttribute("content", resolved);
  existing.replaceWith(replacement);
}

function advisorThemeDescriptor(theme) {
  const descriptors = {
    "category-caballero": { field: "category", value: "caballero", color: "#0d2742" },
    "category-dama": { field: "category", value: "dama", color: "#671b34" },
    "category-unisex": { field: "category", value: "unisex", color: "#555b61" },
    "climate-calor": { field: "climate", value: "calor", color: "#7a3d10" },
    "climate-templado": { field: "climate", value: "templado", color: "#45504d" },
    "climate-frio": { field: "climate", value: "frio", color: "#123a5c" }
  };
  return descriptors[theme] || { field: "neutral", value: "neutral", color: ADVISOR_NEUTRAL_COLOR };
}

function setAdvisorExtendedBackground(color, { animate = false, commitMeta = false } = {}) {
  const resolved = document.body.classList.contains("s32-public") ? "#ffffff" : color || ADVISOR_NEUTRAL_COLOR;
  currentAdvisorBrowserColor = resolved;
  document.documentElement.classList.toggle("advisor-chrome-animating", animate);
  document.body.classList.toggle("advisor-chrome-animating", animate);
  document.documentElement.style.setProperty("--advisor-browser-bg", resolved);
  document.body.style.setProperty("--advisor-browser-bg", resolved);
  // Safari obtiene el color de las zonas externas principalmente del lienzo raíz.
  // Lo escribimos también como background-color real (no solo variable CSS).
  document.documentElement.style.setProperty("background-color", resolved, "important");
  document.body.style.setProperty("background-color", resolved, "important");
  elements.advisorDialog?.style.setProperty("--advisor-browser-bg", resolved);
  if (commitMeta) forceBrowserThemeMeta(resolved);
}

function resetBrowserChrome() {
  if (advisorThemeAnimation) {
    try { advisorThemeAnimation.cancel(); } catch (_) {}
    advisorThemeAnimation = null;
  }
  advisorThemePending = null;
  document.documentElement.classList.remove("advisor-chrome-animating");
  document.body.classList.remove("advisor-chrome-animating");
  document.documentElement.style.removeProperty("--advisor-browser-bg");
  document.body.style.removeProperty("--advisor-browser-bg");
  document.documentElement.style.removeProperty("background-color");
  document.body.style.removeProperty("background-color");
  elements.advisorDialog?.style.removeProperty("--advisor-browser-bg");
  currentAdvisorBrowserColor = ADVISOR_NEUTRAL_COLOR;
  forceBrowserThemeMeta(DEFAULT_BROWSER_THEME_COLOR);
}

function advisorThemeBackground(field, value) {
  return advisorThemeColor(field, value);
}

function commitAdvisorTheme(theme, { commitMeta = true } = {}) {
  const descriptor = advisorThemeDescriptor(theme);
  elements.advisorDialog.dataset.advisorTheme = theme;
  setAdvisorExtendedBackground(descriptor.color, { animate: false, commitMeta });
}

function cancelAdvisorThemeAnimation({ commitPending = true } = {}) {
  if (!advisorThemeAnimation) return;
  try { advisorThemeAnimation.cancel(); } catch (_) {}
  advisorThemeAnimation = null;
  const ripple = elements.advisorDialog?.querySelector(".advisor-theme-ripple");
  const rippleFill = ripple?.querySelector(".advisor-theme-ripple__fill");
  if (ripple) ripple.classList.remove("is-animating");
  if (rippleFill) rippleFill.style.transform = "translateZ(0) scale(0.001)";
  if (commitPending && advisorThemePending) commitAdvisorTheme(advisorThemePending.theme);
  advisorThemePending = null;
}

function animateAdvisorThemeFromButton(button, field, value) {
  const ripple = elements.advisorDialog?.querySelector(".advisor-theme-ripple");
  const rippleFill = ripple?.querySelector(".advisor-theme-ripple__fill");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const theme = `${field}-${advisorThemeKey(value)}`;
  const targetColor = advisorThemeColor(field, value);

  if (!ripple || !rippleFill || reducedMotion) {
    commitAdvisorTheme(theme);
    return;
  }

  // Si el usuario toca otra opción antes de terminar, fijamos primero el estado
  // que ya estaba en transición. Así nunca quedan dos animaciones compitiendo.
  cancelAdvisorThemeAnimation({ commitPending: true });

  const dialogRect = elements.advisorDialog.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  const x = buttonRect.left + buttonRect.width / 2 - dialogRect.left;
  const y = buttonRect.top + buttonRect.height / 2 - dialogRect.top;
  const farX = Math.max(x, dialogRect.width - x);
  const farY = Math.max(y, dialogRect.height - y);
  const radius = Math.ceil(Math.hypot(farX, farY) + 48);
  const size = radius * 2;

  ripple.style.setProperty("--advisor-ripple-x", `${x}px`);
  ripple.style.setProperty("--advisor-ripple-y", `${y}px`);
  ripple.style.setProperty("--advisor-ripple-size", `${size}px`);
  ripple.style.setProperty("--advisor-ripple-color", targetColor);
  rippleFill.style.backgroundColor = targetColor;
  rippleFill.style.transform = "translateZ(0) scale(0.001)";
  ripple.classList.add("is-animating");

  // El fondo extendido de la página cambia con una transición CSS nativa. En
  // Safari 26 esa superficie es la que se usa detrás del Liquid Glass.
  setAdvisorExtendedBackground(targetColor, { animate: true, commitMeta: false });

  advisorThemePending = { theme, color: targetColor };
  advisorThemeAnimation = rippleFill.animate([
    { transform: "translateZ(0) scale(0.001)" },
    { transform: "translateZ(0) scale(1)" }
  ], {
    duration: ADVISOR_THEME_DURATION,
    easing: "cubic-bezier(.18,.72,.16,1)",
    fill: "forwards"
  });

  advisorThemeAnimation.finished.then(() => {
    if (!advisorThemePending || advisorThemePending.theme !== theme) return;
    // La burbuja todavía cubre toda la pantalla cuando fijamos el mismo color
    // debajo. Como ambos son idénticos, no puede existir un salto visual.
    commitAdvisorTheme(theme, { commitMeta: true });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (advisorThemeAnimation) {
        try { advisorThemeAnimation.cancel(); } catch (_) {}
      }
      advisorThemeAnimation = null;
      advisorThemePending = null;
      ripple.classList.remove("is-animating");
      rippleFill.style.transform = "translateZ(0) scale(0.001)";
      document.documentElement.classList.remove("advisor-chrome-animating");
      document.body.classList.remove("advisor-chrome-animating");
    }));
  }).catch(() => {});
}

function updateAdvisorAtmosphere() {
  if (!elements.advisorDialog) return;
  if (advisorThemeAnimation) return;
  const field = ADVISOR_FIELDS[state.advisor.step]?.key;
  const category = state.advisor.answers.category;
  const climate = state.advisor.answers.climate;
  let theme = "neutral";
  if (field === "category" && category) theme = `category-${advisorThemeKey(category)}`;
  if (field === "climate" && climate) theme = `climate-${advisorThemeKey(climate)}`;
  if (elements.advisorResults && !elements.advisorResults.hidden && climate) theme = `climate-${advisorThemeKey(climate)}`;
  commitAdvisorTheme(theme, { commitMeta: elements.advisorDialog.open });
}
function openAdvisor() {
  state.advisor.step = 0;
  state.advisor.answers = { category: "", age: "", occasion: "", profile: "", intensity: "", climate: "" };
  setAdvisorResultReturnActive(false);
  elements.advisorResults.hidden = true; elements.advisorSteps.hidden = false;
  elements.advisorRestart.hidden = true; elements.advisorNext.hidden = false;
  elements.advisorBack.hidden = false; elements.advisorSkip.hidden = false;
  renderAdvisorOptions(); updateAdvisorStep(); updateAdvisorAtmosphere();
  if (!elements.advisorDialog.open) elements.advisorDialog.showModal();
  document.body.classList.add("dialog-open", "advisor-open");
  document.documentElement.classList.add("advisor-open");
  elements.advisorDialog.classList.remove("is-results");
  setAdvisorExtendedBackground(ADVISOR_NEUTRAL_COLOR, { animate: false, commitMeta: true });
  elements.advisorSteps?.scrollTo({ top: 0, behavior: "auto" });
  scheduleCatalogSearchDockUpdate();
}
function closeAdvisor() {
  if (elements.advisorDialog.open) elements.advisorDialog.close();
  document.body.classList.remove("advisor-open");
  document.documentElement.classList.remove("advisor-open");
  elements.advisorDialog.classList.remove("is-results");
  resetBrowserChrome();
  if (!elements.dialog.open) document.body.classList.remove("dialog-open");
  scheduleCatalogSearchDockUpdate();
}
function exitAdvisorToHome() {
  if(window.PriveS32){closePerfume();closeAdvisor();window.PriveS32.go("home");return;}
  // Salida deliberadamente limpia: elimina hash/historial de ficha y cualquier
  // estado temporal del Asesor antes de reconstruir el Home desde cero.
  setAdvisorResultReturnActive(false);
  resetBrowserChrome();
  const cleanUrl = `${location.pathname}${location.search}`;
  location.replace(cleanUrl);
}

function updateAdvisorStep() {
  document.querySelectorAll(".advisor-step").forEach((step, index) => step.classList.toggle("is-active", index === state.advisor.step));
  if (elements.advisorDialog?.open) {
    elements.advisorSteps?.scrollTo({ top: 0, behavior: "auto" });
    elements.advisorResults?.scrollTo({ top: 0, behavior: "auto" });
  }
  const progress = ((state.advisor.step + 1) / ADVISOR_FIELDS.length) * 100;
  elements.advisorProgressBar.style.width = `${progress}%`;
  elements.advisorDialog.dataset.step = String(state.advisor.step);
  if (elements.advisorDialog.open) elements.advisorDialog.scrollTo({top:0,behavior:"auto"});
  elements.advisorDialog.style.setProperty("--step-progress", progress + "%");
  elements.advisorProgressText.textContent = `Paso ${state.advisor.step + 1} de ${ADVISOR_FIELDS.length}`;
  updateAdvisorAtmosphere();
  updateAdvisorNavigation();
}
function updateAdvisorNavigation() {
  elements.advisorBack.disabled = state.advisor.step === 0;
  const field = ADVISOR_FIELDS[state.advisor.step]?.key;
  const hasAnswer = Boolean(field && state.advisor.answers[field]);
  elements.advisorNext.textContent = state.advisor.step === ADVISOR_FIELDS.length - 1 ? "Ver recomendaciones" : "Continuar";
  elements.advisorSkip.textContent = hasAnswer ? "Quitar respuesta" : "Omitir";
}
function advisorAgeRange(value) {
  const ranges = {
    "Menos de 20": [0, 19],
    "20–29": [20, 29],
    "30–44": [30, 44],
    "45+": [45, 100]
  };
  return ranges[value] || null;
}
function advisorMatchScore(perfume, field, value) {
  if (!value) return 0;
  if (field === "category") {
    if (normalize(perfume.category) === normalize(value)) return 1;
    if (normalize(perfume.category) === "unisex" && normalize(value) !== "unisex") return .35;
    return 0;
  }
  if (field === "age") {
    const target = advisorAgeRange(value);
    const min = Number(perfume.ageTrend?.min);
    const max = Number(perfume.ageTrend?.max);
    if (!target || !Number.isFinite(min) || !Number.isFinite(max)) return .45;
    const overlap = Math.max(0, Math.min(max, target[1]) - Math.max(min, target[0]) + 1);
    const targetSize = Math.max(1, target[1] - target[0] + 1);
    if (overlap > 0) return Math.min(1, .62 + .38 * (overlap / targetSize));
    const distance = target[1] < min ? min - target[1] : target[0] - max;
    return distance <= 5 ? .35 : 0;
  }
  if (field === "occasion") {
    return (includesNormalized(perfume.occasions, value) || includesNormalized(perfume.contexts, value)) ? 1 : 0;
  }
  if (field === "profile") {
    if (includesNormalized(perfume.accords, value)) return 1;
    if (includesNormalized(perfume.styleTags, value)) return .72;
    return 0;
  }
  if (field === "intensity") {
    const raw = normalize(perfume.intensity);
    const groups = {
      sutil: ["suave", "sutil"],
      equilibrado: ["moderada", "moderado", "equilibrado", "media"],
      intenso: ["intenso", "muy intenso", "intensa", "muy intensa"]
    };
    const target = normalize(value);
    if ((groups[target] || []).some(item => raw.includes(normalize(item)))) return 1;
    if (target === "equilibrado" && (raw.includes("intens") || raw.includes("suav"))) return .42;
    if ((target === "sutil" && raw.includes("moder")) || (target === "intenso" && raw.includes("moder"))) return .55;
    if (!raw || raw === "desconocida") return .35;
    return 0;
  }
  if (field === "climate") return includesNormalized(perfume.climates, value) ? 1 : 0;
  return 0;
}
function scoreAdvisorPerfume(perfume) {
  const selected = Object.entries(state.advisor.answers).filter(([, value]) => value);
  if (!selected.length) return null;
  const maxWeight = selected.reduce((sum, [field]) => sum + ADVISOR_WEIGHTS[field], 0);
  let earned = 0; const reasons = [];
  selected.forEach(([field, value]) => {
    const match = advisorMatchScore(perfume, field, value);
    if (match <= 0) return;
    earned += ADVISOR_WEIGHTS[field] * match;
    if (match < .5 && field !== "age" && field !== "intensity") return;
    const labels = {
      category: match === 1 ? `Coincide con ${value}` : "Perfil unisex compatible",
      age: `Afinidad orientativa con ${value.toLowerCase()}`,
      occasion: `Encaja con ${value.toLowerCase()}`,
      profile: `Perfil ${value.toLowerCase()}`,
      intensity: `Intensidad ${value.toLowerCase()}`,
      climate: `Funciona en clima ${value.toLowerCase()}`
    };
    reasons.push(labels[field]);
  });
  const percentage = Math.round((earned / maxWeight) * 100);
  return { perfume, percentage, reasons: reasons.slice(0, 5), matched: reasons.length, criteria: selected.length };
}
function advisorRecommendations() {
  const ranked = state.perfumes.map(scoreAdvisorPerfume).filter(Boolean)
    .filter(item => item.percentage >= MIN_RECOMMENDATION_SCORE)
    .sort((a,b) => b.percentage - a.percentage || b.matched - a.matched || a.perfume.name.localeCompare(b.perfume.name,"es"));

  // Mantiene precisión, pero evita que cinco empates del mismo diseñador hagan
  // sentir al Asesor repetitivo cuando existen alternativas casi igual de fuertes.
  const selected = [];
  const usedDesigners = new Set();
  for (const item of ranked) {
    if (selected.length >= 5) break;
    const designer = normalize(item.perfume.designer);
    const bestScore = ranked[0]?.percentage || item.percentage;
    if (!usedDesigners.has(designer) || bestScore - item.percentage > 7 || selected.length >= 4) {
      selected.push(item);
      usedDesigners.add(designer);
    }
  }
  if (selected.length < 5) {
    for (const item of ranked) {
      if (selected.length >= 5) break;
      if (!selected.includes(item)) selected.push(item);
    }
  }
  return selected.slice(0,5);
}

function setAdvisorResultReturnActive(active) {
  state.advisor.resultReturnActive = Boolean(active);
  if (elements.detailBackToAdvisor) {
    elements.detailBackToAdvisor.hidden = !active;
    elements.detailBackToAdvisor.setAttribute("aria-hidden", String(!active));
  }
  elements.dialog?.classList.toggle("detail-has-advisor-return", Boolean(active));
}

function reopenAdvisorResults() {
  if (!state.advisor.resultReturnActive) return;
  if (!elements.advisorDialog.open) elements.advisorDialog.showModal();
  document.body.classList.add("dialog-open", "advisor-open");
  document.documentElement.classList.add("advisor-open");
  elements.advisorDialog.classList.add("is-results");
  elements.advisorResults.hidden = false;
  elements.advisorSteps.hidden = true;
  elements.advisorNext.hidden = true;
  elements.advisorBack.hidden = true;
  elements.advisorSkip.hidden = true;
  elements.advisorRestart.hidden = false;
  showAdvisorResults();
  updateAdvisorAtmosphere();
  scheduleCatalogSearchDockUpdate();
}
function recommendationCard(result, index) {
  const card = document.createElement("article");
  card.className = "advisor-result-card";
  const perfume = result.perfume;
  const top = document.createElement("div"); top.className = "advisor-result-top";
  const stage = document.createElement("div"); stage.className = "s32-result-stage";
  const rank = document.createElement("span"); rank.className = "advisor-rank"; rank.textContent = "#" + (index + 1);
  const photo = document.createElement("img"); photo.alt = perfume.name + " de " + perfume.designer; photo.loading = index === 0 ? "eager" : "lazy"; photo.decoding = "async";
  const missing = document.createElement("span"); missing.className = "s32-result-no-photo"; missing.textContent = "Imagen no disponible"; missing.hidden = true;
  stage.append(photo, rank, missing);
  const copy = document.createElement("div"); copy.className = "s32-result-copy";
  const brand = document.createElement("p"); brand.textContent = perfume.designer;
  const name = document.createElement("h4"); name.textContent = perfume.name;
  const tag = document.createElement("em"); tag.className = "s32-gender"; tag.textContent = perfume.category || ""; tag.dataset.gender = perfume.category || "";
  const score = document.createElement("strong"); score.className = "advisor-score"; score.textContent = result.percentage + "% de coincidencia";
  copy.append(score, brand, name, tag); top.append(stage, copy);
  const why = document.createElement("div"); why.className = "advisor-why";
  const label = document.createElement("span"); label.textContent = "Por qué coincide";
  const list = document.createElement("ul");
  for (const reason of result.reasons) {const li=document.createElement("li");li.textContent=reason;list.append(li);}
  why.append(label,list);
  const button = document.createElement("button"); button.type = "button"; button.textContent = "Ver perfil completo";
  card.append(top,why,button);
  window.PriveImages.bind(photo, perfume.image_url || perfume.imageUrl, () => {photo.hidden=true; missing.hidden=false;});
  card.querySelector("button").addEventListener("click", () => {
    setAdvisorResultReturnActive(true);
    closeAdvisor();
    openPerfume(result.perfume, true, { fromAdvisorResults: true });
  });
  return card;
}
function showAdvisorResults() {
  const selectedCount = Object.values(state.advisor.answers).filter(Boolean).length;
  if (!selectedCount) {
    elements.advisorResultsIntro.textContent = "Selecciona por lo menos un criterio para poder calcular una coincidencia.";
  } else {
    elements.advisorResultsIntro.textContent = `Estos resultados se eligieron en base a tus ${selectedCount} ${selectedCount === 1 ? "criterio seleccionado" : "criterios seleccionados"}, priorizando las fragancias que mejor coinciden con tus gustos.`;
  }
  const results = selectedCount ? advisorRecommendations() : [];
  elements.advisorRecommendations.replaceChildren(...results.map(recommendationCard));
  elements.advisorNoMatch.hidden = results.length > 0;
  elements.advisorSteps.hidden = true; elements.advisorResults.hidden = false;
  elements.advisorDialog.classList.add("is-results");
  elements.advisorNext.hidden = true; elements.advisorBack.hidden = true; elements.advisorSkip.hidden = true;
  elements.advisorRestart.hidden = false;
  elements.advisorProgressBar.style.width = "100%";
  elements.advisorProgressText.textContent = "Recomendación lista";
  elements.advisorDialog.scrollTo({top:0,behavior:"auto"});
  updateAdvisorAtmosphere();
  elements.advisorResults?.scrollTo({ top: 0, behavior: "auto" });
}
function restartAdvisor() {
  elements.advisorDialog.classList.remove("is-results");
  state.advisor.step = 0;
  state.advisor.answers = { category: "", age: "", occasion: "", profile: "", intensity: "", climate: "" };
  elements.advisorResults.hidden = true; elements.advisorSteps.hidden = false;
  elements.advisorRestart.hidden = true; elements.advisorNext.hidden = false;
  elements.advisorBack.hidden = false; elements.advisorSkip.hidden = false;
  renderAdvisorOptions(); updateAdvisorStep();
}

const SEARCH_SESSION_KEY = "prive-public-search-v1";
const SEARCH_SUGGESTIONS = ["Dior", "Aventus", "Imagination", "Ariana Grande", "Victoria's Secret", "Baccarat Rouge", "Louis Vuitton"];
let searchSuggestionIndex = 0;
let searchPlaceholderTimer;
function rotateSearchPlaceholder() {
  if (document.body.classList.contains("s32-public")) { elements.search.placeholder="Buscar perfume o marca";return; }
  if (document.activeElement === elements.search || state.query) return;
  const suggestion = SEARCH_SUGGESTIONS[searchSuggestionIndex % SEARCH_SUGGESTIONS.length];
  elements.search.placeholder = `Busca ${suggestion}...`;
  searchSuggestionIndex += 1;
}
function startSearchPlaceholderRotation() {
  rotateSearchPlaceholder();
  searchPlaceholderTimer = window.setInterval(rotateSearchPlaceholder, 3200);
}
function syncSearchInputs(value) {
  const nextValue = String(value ?? "");
  // Asignar el valor a ambas barras no dispara eventos input, por lo que es seguro
  // y evita que la barra que originó una limpieza conserve texto visualmente.
  if (elements.search) elements.search.value = nextValue;
  if (elements.catalogSearch) elements.catalogSearch.value = nextValue;
  if (elements.catalogSearchClear) elements.catalogSearchClear.hidden = !nextValue.trim();
  document.body.classList.toggle("search-has-query", Boolean(nextValue.trim()));
}
function readSearchFromUrl() {
  try { return new URL(window.location.href).searchParams.get("q") || ""; }
  catch (_) { return ""; }
}
function writeSearchToUrl(query) {
  try {
    const url = new URL(window.location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
  } catch (_) {}
}
function applySearch(value, { scroll = false, scrollBehavior = "smooth" } = {}) {
  state.query = String(value ?? "").trim();
  if(state.query && window.PriveS32) window.PriveS32.go("catalog",{keepFilters:true,keepFocus:true});
  syncSearchInputs(value);
  try {
    if (state.query) sessionStorage.setItem(SEARCH_SESSION_KEY, state.query);
    else sessionStorage.removeItem(SEARCH_SESSION_KEY);
  } catch (_) {}
  writeSearchToUrl(state.query);
  if (looksLikePerfumeCode(state.query)) {
    resolvePublicCodeSearch(state.query);
  } else {
    codeLookupSerial += 1;
    state.codeLookupPending = false;
    state.codeLookupQuery = "";
    state.codeMatchIds = [];
    render();
  }
  if (scroll) scrollToCatalog(scrollBehavior);
}

let catalogSearchEngaged = false;
let catalogSearchPositioning = false;
let catalogSearchPositioningTimer = 0;
let catalogSearchAnchorPending = false;
let catalogSearchAnchorFrame = 0;

function catalogCardsSearchTarget() {
  const catalogGrid = elements.catalog;
  if (!catalogGrid) return null;
  const dockHeight = elements.catalogSearchDock?.getBoundingClientRect().height || 52;
  const viewportOffset = window.visualViewport ? Math.max(0, window.visualViewport.offsetTop || 0) : 0;
  const safeTop = Math.max(14, dockHeight + 16 + viewportOffset);
  const absoluteGridTop = window.scrollY + catalogGrid.getBoundingClientRect().top;
  return Math.max(0, absoluteGridTop - safeTop);
}

function positionCatalogCardsForContextSearch(behavior = "auto") {
  const targetTop = catalogCardsSearchTarget();
  if (targetTop == null) return;
  catalogSearchEngaged = true;
  scheduleCatalogSearchDockUpdate();
  if (Math.abs(window.scrollY - targetTop) < 8) return;

  catalogSearchPositioning = true;
  clearTimeout(catalogSearchPositioningTimer);
  window.scrollTo({ top: targetTop, left: 0, behavior });
  catalogSearchPositioningTimer = window.setTimeout(() => {
    catalogSearchPositioning = false;
    scheduleCatalogSearchDockUpdate();
  }, behavior === "smooth" ? 520 : 120);
}

function scheduleCatalogSearchAnchor(behavior = "auto") {
  cancelAnimationFrame(catalogSearchAnchorFrame);
  catalogSearchAnchorFrame = requestAnimationFrame(() => {
    // Esperar un segundo frame permite que render() reconstruya la primera fila
    // antes de calcular su posición definitiva. Esto evita anclar usando la altura
    // de la consulta anterior.
    catalogSearchAnchorFrame = requestAnimationFrame(() => {
      catalogSearchAnchorFrame = 0;
      positionCatalogCardsForContextSearch(behavior);
    });
  });
}

function beginCatalogSearchSession() {
  catalogSearchEngaged = true;
  catalogSearchAnchorPending = true;
  scheduleCatalogSearchDockUpdate();
  // Movimiento preventivo al tocar la barra. La primera edición de texto vuelve a
  // verificar el ancla después del render, por lo que Safari no puede dejarla a medias.
  scheduleCatalogSearchAnchor("auto");
}

function anchorCatalogSearchAfterFirstEdit() {
  if (!catalogSearchAnchorPending) return;
  catalogSearchAnchorPending = false;
  scheduleCatalogSearchAnchor("auto");
}

function updateCatalogSearchVisualViewport() {
  if (!elements.catalogSearchDock) return;
  const viewport = window.visualViewport;
  // iOS/Safari puede desplazar el visual viewport cuando aparece el teclado.
  // Compensamos ese offset para que el buscador nunca quede arriba de la zona visible.
  const offsetTop = viewport ? Math.max(0, viewport.offsetTop || 0) : 0;
  elements.catalogSearchDock.style.setProperty("--catalog-search-viewport-offset", `${offsetTop}px`);
}
function executeSearch() {
  applySearch(elements.search.value, { scroll: true });
}

elements.categoryFilters.forEach(button => button.addEventListener("click", () => {
  state.category = button.dataset.category || "";
  render();
  scrollToCatalog();
}));
elements.search.addEventListener("focus", () => {
  elements.search.placeholder = "Busca por nombre, diseñador o clave...";
  document.body.classList.add("search-active");
});
elements.search.addEventListener("blur", () => {
  document.body.classList.remove("search-active");
  if (!state.query) rotateSearchPlaceholder();
});
elements.search.addEventListener("input", event => {
  applySearch(event.target.value);
});
elements.search.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    executeSearch();
  }
});
elements.submitSearch.addEventListener("click", executeSearch);
if (elements.catalogSearch) {
  elements.catalogSearch.addEventListener("pointerdown", () => {
    // Cada nueva interacción con la barra inicia una sesión. Si el cliente bajó
    // dentro de Valentino/Dior/etc., el primer resultado vuelve a quedar arriba.
    beginCatalogSearchSession();
  });
  elements.catalogSearch.addEventListener("focus", () => {
    catalogSearchEngaged = true;
    if (!catalogSearchAnchorPending) catalogSearchAnchorPending = true;
    updateCatalogSearchVisualViewport();
    scheduleCatalogSearchDockUpdate();
    scheduleCatalogSearchAnchor("auto");
  });
  elements.catalogSearch.addEventListener("input", event => {
    catalogSearchEngaged = true;
    applySearch(event.target.value);
    // Solo la PRIMERA edición de esta sesión reposiciona, y se hace después de
    // renderizar los resultados nuevos. Las letras siguientes jamás hacen scroll.
    anchorCatalogSearchAfterFirstEdit();
    scheduleCatalogSearchDockUpdate();
  });
  elements.catalogSearch.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      applySearch(event.currentTarget.value);
      anchorCatalogSearchAfterFirstEdit();
      // Enter confirma la consulta y únicamente cierra el teclado móvil.
      event.currentTarget.blur();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.currentTarget.blur();
    }
  });
}
if (elements.catalogSearchClear) {
  elements.catalogSearchClear.addEventListener("click", () => {
    catalogSearchEngaged = true;
    catalogSearchAnchorPending = false;
    applySearch("");
    scheduleCatalogSearchAnchor("auto");
    elements.catalogSearch?.focus({ preventScroll: true });
  });
}
// La barra contextual es una capa interactiva completa: ningún toque dentro de
// su rectángulo puede atravesarla y activar una tarjeta que esté detrás.
if (elements.catalogSearchDock) {
  ["pointerdown", "mousedown", "touchstart", "click"].forEach(type => {
    elements.catalogSearchDock.addEventListener(type, event => {
      // El dock sigue bloqueando cualquier propagación hacia el catálogo, pero
      // en fase burbuja: así los controles internos (incluida la X) reciben
      // primero su evento y funcionan normalmente.
      event.stopPropagation();
    }, { capture: false, passive: type === "touchstart" });
  });
  const dockBox = elements.catalogSearchDock.querySelector(".catalog-search-dock__box");
  dockBox?.addEventListener("click", event => {
    if (event.target === dockBox || event.target === elements.catalogSearchDock.querySelector(".catalog-search-dock__icon")) {
      elements.catalogSearch?.focus({ preventScroll: true });
    }
  });
}

elements.clearSearch.addEventListener("click", () => {
  applySearch("");
  elements.search.focus();
});
elements.designerFilter.addEventListener("change",event=>setFilter("designer",event.target.value));
elements.familyFilter.addEventListener("change",event=>setFilter("family",event.target.value));
elements.resetFilters.addEventListener("click",()=>{state.query="";state.category="";state.designer="";state.family="";state.tags.clear();syncSearchInputs("");elements.designerFilter.value="";elements.familyFilter.value="";render();});
elements.closeDialog.addEventListener("click",()=>{
  if (state.advisor.resultReturnActive) exitAdvisorToHome();
  else if (new URLSearchParams(location.search).get("from") === "new") location.assign("/nuevos/");
  else closePerfume();
});
if (elements.detailBackToAdvisor) {
  elements.detailBackToAdvisor.addEventListener("click", () => {
    if (!state.advisor.resultReturnActive) return;
    closePerfume(false, { preserveAdvisorReturn: true });
    reopenAdvisorResults();
  });
}
elements.dialog.addEventListener("click",event=>{if(event.target===elements.dialog)closePerfume();});
elements.dialog.addEventListener("cancel",event=>{event.preventDefault();closePerfume();});
elements.dialog.addEventListener("scroll", updateDetailScrollProgress, { passive: true });
elements.openAdvisor.addEventListener("click", openAdvisor);
elements.closeAdvisor.addEventListener("click", exitAdvisorToHome);
elements.advisorDialog.addEventListener("click", event => { if (event.target === elements.advisorDialog) exitAdvisorToHome(); });
elements.advisorDialog.addEventListener("cancel", event => { event.preventDefault(); exitAdvisorToHome(); });
elements.advisorBack.addEventListener("click", () => { if (state.advisor.step > 0) { state.advisor.step -= 1; updateAdvisorStep(); } });
elements.advisorSkip.addEventListener("click", () => {
  const field = ADVISOR_FIELDS[state.advisor.step].key;
  state.advisor.answers[field] = "";
  renderAdvisorOptions();
  if (state.advisor.step === ADVISOR_FIELDS.length - 1) showAdvisorResults();
  else { state.advisor.step += 1; updateAdvisorStep(); }
});
elements.advisorNext.addEventListener("click", () => {
  if (state.advisor.step === ADVISOR_FIELDS.length - 1) showAdvisorResults();
  else { state.advisor.step += 1; updateAdvisorStep(); }
});
elements.advisorRestart.addEventListener("click", restartAdvisor);
window.addEventListener("popstate",()=>requestedPerfumeId()?openFromHash():closePerfume(false));

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`No fue posible cargar ${path}.`);
  return response.json();
}

async function loadCorePerfumes() {
  if (!window.PriveCoreAdapter) {
    console.warn("PRIVÉ Core Adapter no está disponible; se usará el catálogo heredado.");
    return [];
  }
  try {
    const manifest = await fetchJson(`data/core/catalog.json?v=${CORE_DATA_VERSION}`);
    const files = Array.isArray(manifest.perfumes) ? manifest.perfumes : [];
    return await Promise.all(files.map(file => fetchJson(`data/core/${file}?v=${CORE_DATA_VERSION}`)));
  } catch (error) {
    console.warn("No fue posible cargar PRIVÉ Core; se usará el catálogo heredado.", error);
    return [];
  }
}


function publicIdentity(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000, readJson = false) {
  if (typeof AbortController === "undefined") return fetch(url, options);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!readJson || !response.ok) return response;
    const rows = await response.json();
    return { ok: response.ok, status: response.status, json: async () => rows };
  } finally {
    window.clearTimeout(timer);
  }
}

const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));

const PUBLIC_PROFILE_BUNDLE = `data/prive-profiles-public.json?v=${CORE_DATA_VERSION}`;

function publicProfileKey(designer, name, category) {
  return `${publicIdentity(designer)}|${publicIdentity(name)}|${publicIdentity(category)}`;
}

async function loadStaticPublicProfiles() {
  try {
    const bundle = await fetchJson(PUBLIC_PROFILE_BUNDLE);
    const rows = Array.isArray(bundle) ? bundle : (Array.isArray(bundle?.profiles) ? bundle.profiles : []);
    return new Map(rows.map(profile => [publicProfileKey(profile.designer, profile.name, profile.category), profile]));
  } catch (error) {
    console.warn("PRIVÉ: perfiles estáticos no disponibles; se usará el catálogo completo como respaldo.", error);
    return null;
  }
}

async function loadLegacyPublicCatalogFromSupabase(timeoutMs = 25000) {
  const response = await fetchWithTimeout(`${PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_public_catalog`, {
    method: "POST",
    headers: { apikey: PUBLIC_SUPABASE_KEY, "Content-Type": "application/json" },
    body: "{}"
  }, timeoutMs, true);
  if (!response.ok) throw Object.assign(new Error(`Supabase catálogo público respondió ${response.status}.`), { status: response.status });
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("La respuesta del catálogo público no es válida.");
  return rows.map(row => {
    const profile = row.profile_data && typeof row.profile_data === "object" && !Array.isArray(row.profile_data) ? row.profile_data : {};
    return {
      ...profile, id: row.id, database_id: row.id, designer: row.designer, name: row.name, category: row.category,
      image_url: row.image_url || null, availability_status: row.availability_status || "available",
      profile_status: row.profile_status || (Object.keys(profile).length ? "enriched" : "basic")
    };
  });
}

// Profiles are cached by database ID and server version, not by perfume name.
// The server sends changed profiles only; an absent or invalid cache triggers a full fetch.
const PUBLIC_PROFILE_CACHE_KEY = "prive-live-profiles-v1";
function readPublicProfileCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(PUBLIC_PROFILE_CACHE_KEY) || "{}");
    return cached && typeof cached === "object" && !Array.isArray(cached) ? cached : {};
  } catch (_) { return {}; }
}
function validPublicProfileEntry(entry) {
  return entry && typeof entry.version === "string" && /^[a-f0-9]{32}$/.test(entry.version) &&
    entry.data && typeof entry.data === "object" && !Array.isArray(entry.data);
}
async function loadPublicCatalogFromSupabase(timeoutMs = 25000) {
  const cache = readPublicProfileCache();
  const versions = Object.create(null);
  for (const [id, entry] of Object.entries(cache)) {
    if (validPublicProfileEntry(entry)) versions[id] = entry.version;
  }
  const response = await fetchWithTimeout(`${PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_public_catalog_versioned`, {
    method: "POST",
    headers: { apikey: PUBLIC_SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_versions: versions })
  }, timeoutMs, true);
  // Older deployments remain compatible; never silently substitute stale static profiles.
  if (response.status === 404 || response.status === 400) return loadLegacyPublicCatalogFromSupabase(timeoutMs);
  if (!response.ok) throw Object.assign(new Error(`Supabase catálogo versionado respondió ${response.status}.`), { status: response.status });
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("Respuesta de catálogo versionado inválida.");
  const nextCache = Object.create(null);
  const perfumes = [];
  for (const row of rows) {
    const entry = Object.prototype.hasOwnProperty.call(row, "profile_data")
      ? { version: row.profile_version, data: row.profile_data }
      : cache[row.id];
    if (!validPublicProfileEntry(entry) || entry.version !== row.profile_version) {
      try { localStorage.removeItem(PUBLIC_PROFILE_CACHE_KEY); } catch (_) {}
      return loadLegacyPublicCatalogFromSupabase(timeoutMs);
    }
    nextCache[row.id] = entry;
    perfumes.push({ ...entry.data, id: row.id, database_id: row.id,
      designer: row.designer, name: row.name, category: row.category,
      image_url: row.image_url || null, availability_status: row.availability_status || "available",
      profile_status: row.profile_status || (Object.keys(entry.data).length ? "enriched" : "basic") });
  }
  try { localStorage.setItem(PUBLIC_PROFILE_CACHE_KEY, JSON.stringify(nextCache)); } catch (_) {}
  return perfumes;
}

async function loadProductionCatalog() {
  // Supabase remains authoritative. Tolerate slow mobile links without serving stale data.
  const cacheKey = (PUBLIC_SUPABASE_URL ? "live" : "demo") + ":catalog";
  const cached = window.PrivePublicCache.read(cacheKey,90000);
  if (cached !== null) return {perfumes:cached,source:"session-cache"};
  const timeouts = [20000, 30000];
  let firstError;
  for (let attempt = 0; attempt < timeouts.length; attempt++) {
    try {
      const perfumes = await loadPublicCatalogFromSupabase(timeouts[attempt]);
      window.PrivePublicCache.write(cacheKey,perfumes);
      return { perfumes, source: PUBLIC_SUPABASE_URL ? (attempt ? "supabase-retry" : "supabase") : "demo" };
    } catch (error) {
      firstError ||= error;
      const permanent = error.status >= 400 && error.status < 500 && error.status !== 408;
      if (permanent || attempt === timeouts.length - 1) { if (error !== firstError) error.cause = firstError; throw error; }
      const loading = elements.catalog.querySelector('.catalog-loading');
      if (loading) loading.textContent = `La conexión está tardando. Reintentando (${attempt + 2}/${timeouts.length})…`;
      await wait(attempt === 0 ? 1000 : 2200);
    }
  }
}

let catalogDockFrame = 0;
function updateCatalogSearchDock() {
  catalogDockFrame = 0;
  if (!elements.catalogSearchDock) return;
  const catalogSection = document.getElementById("catalogo");
  const catalogGrid = elements.catalog;
  if (!catalogSection || !catalogGrid) return;
  updateCatalogSearchVisualViewport();
  const gridRect = catalogGrid.getBoundingClientRect();
  const sectionRect = catalogSection.getBoundingClientRect();
  const dialogOpen = document.body.classList.contains("dialog-open");
  const searchFocused = document.activeElement === elements.catalogSearch;
  const catalogThreshold = Math.min(window.innerHeight * .58, 520);
  const inCatalogZone = gridRect.top <= catalogThreshold && sectionRect.bottom > 96;

  // Solo abandonamos el modo de búsqueda cuando el usuario realmente volvió al Home.
  // No lo apagamos por pequeños saltos de layout, re-render, teclado o cierre de ficha.
  if (!dialogOpen && !searchFocused && !catalogSearchPositioning && sectionRect.top > catalogThreshold + 80) {
    catalogSearchEngaged = false;
  }

  const shouldShow = !dialogOpen && (searchFocused || catalogSearchPositioning || catalogSearchEngaged || inCatalogZone);
  elements.catalogSearchDock.classList.toggle("is-visible", shouldShow);
  elements.catalogSearchDock.setAttribute("aria-hidden", String(!shouldShow));
}
function scheduleCatalogSearchDockUpdate() {
  if (catalogDockFrame) return;
  catalogDockFrame = requestAnimationFrame(updateCatalogSearchDock);
}


function monthLabelFromDate(value) {
  const date = value ? new Date(`${value}T12:00:00`) : new Date();
  const text = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric" }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function perfumeById(id) {
  return state.perfumes.find(perfume => perfume.id === id) || null;
}
function topRows(scope = "Todos") {
  return state.monthlyTop.filter(row => row.scope === scope).sort((a,b) => a.rank - b.rank);
}
function currentSeasonLabel() {
  const month = new Date().getMonth() + 1;
  if ([12,1,2].includes(month)) return "Invierno";
  if ([3,4,5].includes(month)) return "Primavera";
  if ([6,7,8].includes(month)) return "Verano";
  return "Otoño";
}
function profileMatches(label, limit = 3) {
  const wanted = normalize(label);
  const rankedIds = new Set(topRows("Todos").map(row => row.perfume_id));
  const source = [...state.perfumes.filter(p => rankedIds.has(p.id)), ...state.perfumes.filter(p => !rankedIds.has(p.id))];
  return source.filter(p => p.availability_status !== "out_of_stock" && p.image_url && perfumeTags(p).some(tag => normalize(tag).includes(wanted))).slice(0, limit);
}
function bannerSlide({ eyebrow, title, copy, perfume, target = "/top/", action = "Ver más", theme }) {
  const current = perfumeById(perfume?.id || perfume?.perfume_id);
  const image = current?.image_url || perfume?.image_url || perfume?.imageUrl || "";
  const designer = perfume?.designer || "PRIVÉ";
  const name = perfume?.name || perfume?.perfume_name || "Descubre la colección";
  const perfumeId = perfume?.id || perfume?.perfume_id || "";
  return { eyebrow, title, copy, image, designer, name, perfumeId, target, action, theme };
}
function genderTheme(perfume) {
  return ({dama:"women",caballero:"men",unisex:"unisex"})[normalize(perfume.category)] || "unisex";
}
function buildPublicBanners() {
  const slides = [];
  const group = (label, items) => { if(items.length) slides.push({label,items}); };
  const newest = state.newArrivals.map(row => perfumeById(row.perfume_id) || row).filter(p => p.image_url);
  group("Lo nuevo",newest.map(p => bannerSlide({eyebrow:"RECIÉN INCORPORADOS",title:"Descubre lo nuevo",copy:p.name || p.perfume_name,perfume:p,target:"/nuevos/",action:"Explorar",theme:genderTheme(p)})));
  group("Favoritos del mes",topRows("Todos").map(p => bannerSlide({eyebrow:"TOP DEL MES",title:"Favoritos del mes",copy:p.perfume_name,perfume:p,target:"/top/",action:"Ver Top 5",theme:"favorites"})));
  for(const [scope,theme] of [["Caballero","men"],["Dama","women"]]){
    group(scope,topRows(scope).map(p => bannerSlide({eyebrow:scope.toUpperCase(),title:p.perfume_name,copy:Number(p.rank)===1?`El favorito de ${scope} según pedidos confirmados.`:`#${p.rank} entre los más vendidos de ${scope}.`,perfume:p,target:`/top/?scope=${scope}`,action:"Ver ranking",theme})));
  }
  group("Dulce",profileMatches("Dulce").map(p=>bannerSlide({eyebrow:"PERFIL DULCE",title:p.name,copy:"Para quienes buscan un perfil dulce y envolvente.",perfume:p,target:`#perfume=${encodeURIComponent(p.id)}`,action:"Ver fragancia",theme:"sweet"})));
  const season=currentSeasonLabel();
  group(season,profileMatches(season).map(p=>bannerSlide({eyebrow:`${season.toUpperCase()} EN PRIVÉ`,title:p.name,copy:`Una recomendación del catálogo para ${season.toLowerCase()}.`,perfume:p,target:`#perfume=${encodeURIComponent(p.id)}`,action:"Ver recomendación",theme:({Invierno:"winter",Primavera:"women",Verano:"men",Otoño:"sweet"})[season]})));
  return slides;
}
let bannerTimer = 0, bannerFlipTimer = 0;
let bannerTouchStartX = 0;
let bannerGroups = [], bannerItemIndex = 0;
const bannerReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const bannerSaveData = () => navigator.connection?.saveData === true;
function hydrateBannerPanel(panel) {
  const img = panel?.querySelector("img[data-banner-src]");
  if (!img || img.dataset.bound) return;
  img.dataset.bound = "1";
  window.PriveImages.bind(img,img.dataset.bannerSrc);
}
function updateBannerVariant(article, index, animate = false) {
  const panels=[...article.querySelectorAll(".s32-banner-variant")];
  if(!panels.length) return;
  const current = panels[index];
  panels.forEach((panel,i)=>{panel.hidden=i!==index;panel.classList.remove("is-entering","is-turning");});
  article.dataset.theme=current.dataset.theme;
  if(article.classList.contains("is-active")){
    hydrateBannerPanel(current);
    if(!bannerSaveData() && !bannerReduced() && panels.length>1) hydrateBannerPanel(panels[(index+1)%panels.length]);
  }
  if(animate) current.classList.add("is-entering");
  const next = article.querySelector(".s32-banner-variant-next");
  if(next){next.textContent=`${index+1}/${panels.length} ›`;next.setAttribute("aria-label",`Siguiente perfume, ${index+1} de ${panels.length}`);}
}
function showBanner(index, { restart = true } = {}) {
  clearTimeout(bannerFlipTimer);
  const slides=bannerGroups;
  if (!slides.length || !elements.bannerTrack) return;
  state.bannerIndex = (index + slides.length) % slides.length;
  bannerItemIndex=0;
  elements.bannerTrack.style.transform = `translate3d(${-state.bannerIndex * 100}%,0,0)`;
  [...elements.bannerTrack.children].forEach((slide,i)=>{
    slide.classList.toggle("is-active",i===state.bannerIndex);
    // Offscreen articles are not keyboard-focusable.
    slide.inert=i!==state.bannerIndex;
    if(i===state.bannerIndex)updateBannerVariant(slide,0);
  });
  [...elements.bannerDots.children].forEach((dot, i) => {
    const active = i === state.bannerIndex;
    dot.classList.toggle("is-active", active);
    dot.setAttribute("aria-current", active ? "true" : "false");
  });
  if (restart) startBannerRotation();
}
function nextBannerVariant({manual=false}={}) {
  const group=bannerGroups[state.bannerIndex];
  const article=elements.bannerTrack?.children[state.bannerIndex];
  if(!group || !article || group.items.length<2) return;
  clearTimeout(bannerFlipTimer);
  const next=(bannerItemIndex+1)%group.items.length;
  const old=article.querySelector(".s32-banner-variant:not([hidden])");
  const commit=()=>{
    bannerItemIndex=next;
    updateBannerVariant(article,next,!bannerReduced());
    startBannerRotation();
  };
  clearTimeout(bannerTimer);
  if(bannerReduced()) {commit();return;}
  old?.classList.remove("is-entering");old?.classList.add("is-turning");
  bannerFlipTimer=setTimeout(commit,260);
}
function startBannerRotation() {
  clearTimeout(bannerTimer);
  if (!bannerGroups.length || bannerReduced() || bannerSaveData()) return;
  const group=bannerGroups[state.bannerIndex];
  const canMove=group.items.length>1 || bannerGroups.length>1;
  if(!canMove)return;
  bannerTimer=window.setTimeout(()=>{
    const rect=elements.bannerViewport.getBoundingClientRect();
    if(rect.bottom<=0 || rect.top>=window.innerHeight || document.hidden || document.body.dataset.s32View!=="home" || elements.dialog.open || elements.advisorDialog.open || elements.bannerViewport.matches(":focus-within")) {startBannerRotation();return;}
    if(bannerItemIndex<group.items.length-1) nextBannerVariant();
    else if(bannerGroups.length>1)showBanner(state.bannerIndex+1);
    else nextBannerVariant();
  },group.items.length>1?3800:6500);
}
function bannerParticles() {
  return `<span class="s32-banner-particles" aria-hidden="true">${Array.from({length:18},(_,i)=>`<i style="--x:${(i*37+9)%100}%;--delay:-${(i*.43)%5}s;--duration:${3+(i%4)*.65}s;--hue:${[14,42,180,211,322][i%5]};--spin:${i%2?230:-210}deg"></i>`).join("")}</span>`;
}
function renderPublicBanners() {
  if (!elements.bannerTrack || !elements.bannerDots) return;
  clearTimeout(bannerTimer);clearTimeout(bannerFlipTimer);
  const slides = bannerGroups = buildPublicBanners();
  elements.bannerTrack.replaceChildren();
  elements.bannerDots.replaceChildren();
  if (!slides.length) {
    elements.bannerViewport?.closest(".prive-banner-carousel")?.setAttribute("hidden", "");
    return;
  }
  elements.bannerViewport?.closest(".prive-banner-carousel")?.removeAttribute("hidden");
  slides.forEach((group,index)=>{
    const article=document.createElement("article");
    article.className="prive-banner-slide s32-themed-banner";
    article.dataset.theme=group.items[0].theme;
    article.innerHTML=bannerParticles();
    group.items.forEach((slide,itemIndex)=>{
      const panel=document.createElement("div");
      panel.className="s32-banner-variant";panel.dataset.theme=slide.theme;panel.hidden=itemIndex!==0;
      panel.innerHTML=`
      <div class="prive-banner-copy">
        <span class="prive-banner-eyebrow"></span>
        <h3></h3>
        <p></p>
        <button type="button" class="prive-banner-cta"></button>
      </div>
      <div class="prive-banner-product">${slide.image?'<img loading="eager" decoding="async">':""}</div>`;
      panel.querySelector(".prive-banner-eyebrow").textContent=slide.eyebrow;
      panel.querySelector("h3").textContent=slide.title;
      panel.querySelector("p").textContent=slide.copy;
      const cta=panel.querySelector(".prive-banner-cta");
      cta.textContent=slide.action+" →";
      cta.addEventListener("click",()=>{
        if (slide.perfumeId && slide.target.startsWith("#perfume=")) {
          const perfume=perfumeById(slide.perfumeId);if(perfume) openPerfume(perfume,true);return;
        }
        if(slide.target.startsWith("/"))window.location.assign(slide.target);
        else document.querySelector(slide.target)?.scrollIntoView({behavior:"smooth",block:"start"});
      });
      if(slide.image){
        const img=panel.querySelector("img");img.alt=`${slide.name} de ${slide.designer}`;
        img.dataset.bannerSrc=slide.image;
      }
      article.appendChild(panel);
    });
    if(group.items.length>1){
      const next=document.createElement("button");
      next.type="button";next.className="s32-banner-variant-next";
      next.addEventListener("click",()=>nextBannerVariant({manual:true}));
      article.appendChild(next);
    }
    updateBannerVariant(article,0);
    elements.bannerTrack.appendChild(article);
    const dot=document.createElement("button");dot.type="button";dot.className="prive-banner-dot";
    dot.setAttribute("aria-label",`Mostrar ${group.label}`);
    dot.addEventListener("click",()=>showBanner(index));elements.bannerDots.appendChild(dot);
  });
  showBanner(Math.min(state.bannerIndex, slides.length-1));
}
function renderTopSales() {
  if (!elements.topSalesGrid) return;
  const rows = topRows(state.topScope);
  const monthStart = state.monthlyTop[0]?.month_start;
  if (elements.topSalesMonth) elements.topSalesMonth.textContent = monthStart ? `· ${monthLabelFromDate(monthStart)}` : "";
  elements.topSalesGrid.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "top-sales-empty";
    empty.textContent = `Aún no hay suficientes pedidos confirmados de ${state.topScope === "Todos" ? "este mes" : state.topScope} para mostrar un ranking.`;
    elements.topSalesGrid.appendChild(empty);
    return;
  }
  rows.forEach(row => {
    const perfume = perfumeById(row.perfume_id);
    const card = document.createElement("button");
    card.type = "button";
    card.className = `top-sales-card top-sales-card--rank-${row.rank}`;
    card.innerHTML = `
      <span class="top-sales-rank" aria-label="Puesto ${row.rank}">#${row.rank}${Number(row.rank) === 1 ? ' <span class="s32-hot-flame" aria-hidden="true"><i></i><b></b><u></u></span>' : ""}</span>
      <span class="top-sales-image">${row.image_url ? `<img alt="" loading="lazy" decoding="async">` : ""}</span>
      <span class="top-sales-copy"><small>${row.designer}</small><strong>${row.perfume_name}</strong><em>${row.category}</em></span>
      <span class="top-sales-open" aria-hidden="true">→</span>`;
    const label=card.querySelector("em"); label.className="s32-gender"; label.dataset.gender=row.category||"";
    card.addEventListener("click", () => perfume && openPerfume(perfume, true));
    if (row.image_url) window.PriveImages.bind(card.querySelector(".top-sales-image img"), row.image_url);
    elements.topSalesGrid.appendChild(card);
  });
}
async function loadPublicDiscovery() {
  const [top, arrivals] = await Promise.allSettled([
    window.PrivePublicCache.discovery("top",PUBLIC_SUPABASE_URL,PUBLIC_SUPABASE_KEY),
    window.PrivePublicCache.discovery("arrivals",PUBLIC_SUPABASE_URL,PUBLIC_SUPABASE_KEY)
  ]);
  state.monthlyTop = top.status === "fulfilled" ? top.value : [];
  state.newArrivals = arrivals.status === "fulfilled" ? arrivals.value.slice(0,8) : [];
  if(top.status === "rejected" || arrivals.status === "rejected") console.warn("PRIVÉ: algún destacado no está disponible.");
  renderPublicBanners();
  renderTopSales();
  window.PriveS32?.discovery();
}
function setupDiscoveryControls() {
  elements.topSalesTabs?.addEventListener("click", event => {
    const button = event.target.closest("[data-top-scope]");
    if (!button) return;
    state.topScope = button.dataset.topScope || "Todos";
    [...elements.topSalesTabs.querySelectorAll("[data-top-scope]")].forEach(item => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
    });
    renderTopSales();
  });
  elements.bannerPrev?.addEventListener("click", () => showBanner(state.bannerIndex - 1));
  elements.bannerNext?.addEventListener("click", () => showBanner(state.bannerIndex + 1));
  elements.bannerViewport?.addEventListener("touchstart", event => { bannerTouchStartX = event.touches?.[0]?.clientX || 0; }, { passive:true });
  elements.bannerViewport?.addEventListener("touchend", event => {
    const endX = event.changedTouches?.[0]?.clientX || 0;
    const delta = endX - bannerTouchStartX;
    if (Math.abs(delta) < 42) return;
    showBanner(state.bannerIndex + (delta < 0 ? 1 : -1));
  }, { passive:true });
}
setupDiscoveryControls();

async function init(){
  if (!requestedPerfumeId()) {
    history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
  try{
    // Producción: una sola solicitud de datos. La ruta histórica de 547 JSON
    // individuales queda únicamente como respaldo si el bundle no existe.
    const production = await loadProductionCatalog();
    state.perfumes = production.perfumes;
    window.dispatchEvent(new Event("prive-catalog-ready"));
    try {
      const urlQuery = readSearchFromUrl();
      const savedQuery = sessionStorage.getItem(SEARCH_SESSION_KEY);
      if (urlQuery) state.query = urlQuery;
      else if (savedQuery && !state.query) state.query = savedQuery;
    } catch (_) {}
    console.info(`PRIVÉ: ${state.perfumes.length} fragancias cargadas desde ${production.source}.`);
    populateFilters(); render(); syncSearchInputs(state.query); renderAdvisorOptions(); startSearchPlaceholderRotation(); openFromHash(); scheduleCatalogSearchDockUpdate(); loadPublicDiscovery(); if (looksLikePerfumeCode(state.query)) resolvePublicCodeSearch(state.query);
  }catch(error){
    elements.catalog.innerHTML = `
      <div class="catalog-network-error" role="alert">
        <strong>No pudimos conectar con el catálogo.</strong>
        <span>La página sí cargó, pero la conexión de datos no respondió.</span>
        <button id="retryCatalogConnection" type="button">Reintentar conexión</button>
      </div>`;
    document.getElementById("retryCatalogConnection")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "Conectando…";
      try {
        const production = await loadProductionCatalog();
        state.perfumes = production.perfumes;
        window.dispatchEvent(new Event("prive-catalog-ready"));
        populateFilters();
        render();
        syncSearchInputs(state.query);
        renderAdvisorOptions();
        startSearchPlaceholderRotation();
        openFromHash();
        scheduleCatalogSearchDockUpdate();
        loadPublicDiscovery();
        if (looksLikePerfumeCode(state.query)) resolvePublicCodeSearch(state.query);
      } catch (retryError) {
        button.disabled = false;
        button.textContent = "Reintentar conexión";
        console.error(retryError);
      }
    });
    console.error(error);
  }
}

window.addEventListener("scroll", () => {
  scheduleCatalogSearchDockUpdate();
  const now = performance.now();
  const deltaY = Math.abs(window.scrollY - lastCatalogScrollY);
  const deltaT = Math.max(1, now - lastCatalogScrollTime);
  const velocity = deltaY / deltaT;
  lastCatalogScrollY = window.scrollY;
  lastCatalogScrollTime = now;
  if (velocity > 1.25 || deltaY > 320) catalogScrollBusy = true;
  scheduleCatalogChunkSweep();
  queueNearbyCatalogImages();
  // Nunca descargamos imágenes durante el desplazamiento: hacerlo provoca
  // parpadeo visible cuando Safari alterna entre liberar y volver a pedir recursos.
  clearTimeout(catalogScrollIdleTimer);
  catalogScrollIdleTimer = window.setTimeout(() => {
    catalogScrollBusy = false;
    updateCatalogChunks();
    releaseFarCatalogImages();
    queueNearbyCatalogImages();
    pumpCatalogImageQueue();
  }, CATALOG_IDLE_DELAY);
}, { passive: true });

function restorePublicSearchState() {
  const urlQuery = readSearchFromUrl();
  let savedQuery = "";
  try { savedQuery = sessionStorage.getItem(SEARCH_SESSION_KEY) || ""; } catch (_) {}
  const query = urlQuery || savedQuery || state.query || "";

  if (query !== state.query) {
    state.query = query;
    render();
  }
  syncSearchInputs(query);
  if (query) {
    try { sessionStorage.setItem(SEARCH_SESSION_KEY, query); } catch (_) {}
  }
  scheduleCatalogSearchDockUpdate();
}

window.addEventListener("pagehide", () => {
  const currentValue = String(elements.catalogSearch?.value || elements.search?.value || state.query || "").trim();
  if (!currentValue) return;
  try { sessionStorage.setItem(SEARCH_SESSION_KEY, currentValue); } catch (_) {}
  writeSearchToUrl(currentValue);
});

window.addEventListener("pageshow", event => {
  // En Safari/iPhone el DOM puede regresar desde bfcache con los resultados
  // filtrados pero el input visual vacío. La fuente de verdad al volver es
  // sessionStorage, no el valor que Safari decidió restaurar en el campo.
  restorePublicSearchState();
  requestAnimationFrame(() => restorePublicSearchState());
  window.setTimeout(restorePublicSearchState, 120);
  window.setTimeout(restorePublicSearchState, 420);

  // Conservamos la posición que Safari restauró al volver.
  if (!event.persisted && !location.hash.startsWith("#perfume=") && window.scrollY < 2) {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) restorePublicSearchState();
});
if (document.documentElement.classList.contains("prive-access-locked")) {
  const entryObserver = new MutationObserver(() => {
    if (!document.documentElement.classList.contains("prive-access-locked")) { entryObserver.disconnect(); init(); }
  });
  entryObserver.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
} else init();

if (typeof ResizeObserver !== "undefined" && elements.detailBottleStage) {
  const detailStageObserver = new ResizeObserver(() => layoutDetailBottle());
  detailStageObserver.observe(elements.detailBottleStage);
}
window.addEventListener("resize", () => { layoutDetailBottle(); updateCatalogSearchVisualViewport(); scheduleCatalogSearchDockUpdate(); }, { passive: true });
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => { updateCatalogSearchVisualViewport(); scheduleCatalogSearchDockUpdate(); }, { passive: true });
  window.visualViewport.addEventListener("scroll", () => { updateCatalogSearchVisualViewport(); scheduleCatalogSearchDockUpdate(); }, { passive: true });
}


/* S15 V1.1 · Reproducir la entrada del catálogo después de "Compra con confianza" */
window.addEventListener("prive:catalog-entered", () => {
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  const revealNodes = [...document.querySelectorAll("#inicio .reveal")];
  revealNodes.forEach(node => {
    node.style.animation = "none";
    node.style.opacity = "0";
    node.style.transform = "translateY(16px)";
  });
  document.body.offsetHeight;
  revealNodes.forEach(node => {
    node.style.animation = "";
    node.style.opacity = "";
    node.style.transform = "";
  });
});


/* S15 V1.4 · Safari: integrar visualmente barras del navegador con la pantalla activa */
const priveThemeMeta = document.querySelector('meta[name="theme-color"]');
function updatePriveThemeColor() {
  if (!priveThemeMeta) return;
  if(document.body.classList.contains("s32-public")){priveThemeMeta.setAttribute("content","#faf7f2");return;}
  const catalogTop = document.querySelector("#catalogo")?.getBoundingClientRect().top ?? Infinity;
  priveThemeMeta.setAttribute("content", catalogTop < 90 ? "#eeeae2" : "#07090d");
}
window.addEventListener("scroll", updatePriveThemeColor, { passive: true });
window.addEventListener("pageshow", () => window.setTimeout(updatePriveThemeColor, 80));
updatePriveThemeColor();

