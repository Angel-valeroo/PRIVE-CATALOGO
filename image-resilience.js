/* S27: prefer WebP only for our legacy catalog files; keep original URLs as fallback. */
(() => {
  const base = new URL('.', document.currentScript.src);
  const official = new Set(['www.perfumeriaprive.com', 'perfumeriaprive.com', 'angel-valeroo.github.io']);
  const legacy = /(?:^|\/)IMAGES\/(Caballero|Dama|Unisex)\/([A-Z0-9_-]+)\.avif$/i;
  function candidates(value) {
    const raw = String(value || '').trim();
    if (!raw) return [];
    let url;
    try {
      const relative = /^(?:\.\.\/|\.\/|\/)*IMAGES\//i.test(raw);
      url = relative ? new URL(raw.replace(/^(?:\.\.\/|\.\/|\/)+/, ''), base) : new URL(raw, base);
    } catch (_) { return []; }
    if (!['http:', 'https:', 'file:'].includes(url.protocol)) return [];
    const match = url.pathname.match(legacy);
    const isLocal = url.origin === base.origin || official.has(url.hostname.toLowerCase());
    if (!match || !isLocal) return [url.href];
    const localWebp = new URL(`IMAGES/${match[1]}/${match[2]}.webp`, base);
    const localAvif = new URL(`IMAGES/${match[1]}/${match[2]}.avif`, base);
    return [...new Set([localWebp.href, localAvif.href, url.href])];
  }
  function bind(img, value, onFailure) {
    if (!img) return;
    const urls = candidates(value);
    let next = 0;
    const advance = () => {
      if (next < urls.length) { img.src = urls[next++]; return; }
      img.onerror = null;
      img.removeAttribute('src');
      if (onFailure) onFailure(img);
      else img.hidden = true;
    };
    img.onerror = advance;
    advance();
  }
  window.PriveImages = { candidates, bind };
})();
