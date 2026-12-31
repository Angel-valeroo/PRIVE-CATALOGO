/* S35.16 — consulta pública, solo lectura, del stock central. */
(() => {
  const body = document.body;
  const view = document.getElementById("publicStockView");
  const entries = [...document.querySelectorAll("[data-public-stock-open]")];
  const defaultView = document.getElementById("publicCatalogDefault");
  const grid = document.getElementById("publicStockGrid");
  const previewRail = document.getElementById("publicStockPreviewRail");
  const search = document.getElementById("publicStockSearch");
  const empty = document.getElementById("publicStockEmpty");
  const pieces = document.getElementById("publicStockPieces");
  const aromas = document.getElementById("publicStockAromas");
  const filters = [...document.querySelectorAll("[data-stock-category]")];
  const API = "https://uqjrotqqquorsagwiara.supabase.co";
  const KEY = "sb_publishable_KV6_5XskGXe8mCg-6vfkiA_vNMKDZNP";
  let rows = [];
  let category = "";
  let request;

  const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const matches = row => {
    const q = normalize(search?.value);
    return (!category || row.category === category) && (!q || [row.name, row.designer, row.category].some(value => normalize(value).includes(q)));
  };
  const imageUrl = value => String(value || "").startsWith("http") ? value : `/${String(value || "").replace(/^\//, "")}`;

  function card(row, openDetail = true) {
    const button = document.createElement("button");
    button.type = "button";
    const gender = normalize(row.category);
    const genderClass = gender === "dama" ? "dama" : gender === "caballero" ? "caballero" : "unisex";
    button.className = `s35-public-stock-card s35-public-stock-card--${genderClass}`;
    button.setAttribute("aria-label", `Ver ficha de ${row.name}`);
    const stage = document.createElement("span");
    stage.className = "s35-public-stock-card__image";
    const img = document.createElement("img");
    img.alt = row.name;
    img.loading = "lazy";
    img.decoding = "async";
    stage.append(img);
    const copy = document.createElement("span");
    copy.className = "s35-public-stock-card__copy";
    copy.innerHTML = `<strong></strong><small></small><em></em><b></b>`;
    copy.querySelector("strong").textContent = row.name;
    copy.querySelector("small").textContent = row.designer || "PRIVÉ";
    copy.querySelector("em").textContent = row.category || "Unisex";
    copy.querySelector("em").className = `s35-public-stock-card__gender s35-public-stock-card__gender--${genderClass}`;
    copy.querySelector("b").textContent = `${row.available} ${row.available === 1 ? "disponible" : "disponibles"}`;
    button.append(stage, copy);
    const bind = window.PriveImages?.bind;
    if (bind) bind(img, imageUrl(row.image_url));
    else img.src = imageUrl(row.image_url);
    button.addEventListener("click", () => {
      if (!openDetail) return setMode(true);
      const perfume = window.PriveCatalogAPI?.getPerfumeById(row.perfume_id) || {
        id: row.perfume_id, name: row.name, designer: row.designer, category: row.category, image_url: row.image_url
      };
      window.PriveCatalogAPI?.openPerfume(perfume);
    });
    return button;
  }

  function renderPreview() {
    if (!previewRail) return;
    const previewRows = rows.filter(row => Number(row.available || 0) > 0).slice(0, 8);
    previewRail.replaceChildren(...previewRows.map(row => card(row, false)));
    if (!previewRows.length) previewRail.innerHTML = '<p class="s32-loading">No hay perfumes disponibles en este momento.</p>';
  }

  function render() {
    const filtered = rows.filter(matches);
    const total = filtered.reduce((sum, row) => sum + Number(row.available || 0), 0);
    pieces.textContent = total.toLocaleString("es-MX");
    aromas.textContent = filtered.length.toLocaleString("es-MX");
    grid.replaceChildren(...filtered.map(card));
    empty.hidden = filtered.length !== 0;
  }

  async function load(force = false) {
    if (force) request = null;
    if (request) return request;
    request = fetch(`${API}/rest/v1/rpc/get_public_available_stock`, {
      method: "POST",
      headers: { apikey: KEY, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store"
    }).then(response => {
      if (!response.ok) throw new Error(`Stock público respondió ${response.status}`);
      return response.json();
    }).then(data => {
      rows = Array.isArray(data) ? data : [];
      renderPreview();
      render();
    }).catch(error => {
      console.warn("PRIVÉ: no se pudo cargar el stock público", error);
      grid.innerHTML = '<p class="s35-public-stock__empty">No pudimos consultar el stock en este momento.</p>';
    });
    return request;
  }

  async function setMode(enabled, updateUrl = true) {
    if (!view || !defaultView) return;
    if (enabled && body.dataset.s32View !== "catalog") window.PriveS32?.go("catalog", { keepFilters: true });
    body.dataset.publicStock = enabled ? "true" : "false";
    view.hidden = !enabled;
    entries.forEach(item => { item.hidden = enabled; });
    defaultView.hidden = enabled;
    if (updateUrl) {
      const url = new URL(location.href);
      if (enabled) url.searchParams.set("stock", "available"); else url.searchParams.delete("stock");
      history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    if (enabled) {
      window.scrollTo({ top: 0, behavior: "auto" });
      await load(true);
    }
  }

  entries.forEach(item => item.addEventListener("click", () => setMode(true)));
  document.querySelectorAll("[data-public-stock-close]").forEach(button => button.addEventListener("click", () => setMode(false)));
  search?.addEventListener("input", render);
  filters.forEach(button => button.addEventListener("click", () => {
    category = button.dataset.stockCategory || "";
    filters.forEach(item => item.classList.toggle("is-active", item === button));
    render();
  }));
  window.addEventListener("prive-catalog-ready", () => {
    if (previewRail) load();
    if (body.dataset.publicStock === "true") render();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && body.dataset.publicStock === "true") load(true);
  });
  const params = new URLSearchParams(location.search);
  if (params.get("stock") === "available") setMode(true, false);
  if (previewRail && document.readyState !== "loading") load();
})();
