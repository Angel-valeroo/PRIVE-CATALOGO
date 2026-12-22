/* Public read-only data cache. Preview and production never share keys. */
(() => {
  const prefix = "prive-public-v32.11:";
  const pending = new Map();
  const storage = kind => kind === "local" ? localStorage : sessionStorage;
  function read(key, ttl, kind = "session") {
    try {
      const entry = JSON.parse(storage(kind).getItem(prefix + key) || "null");
      const age = Date.now() - entry?.at;
      if (age >= 0 && age < ttl && Array.isArray(entry?.data)) return entry.data;
      if (entry) storage(kind).removeItem(prefix + key);
    } catch (_) {}
    return null;
  }
  function write(key, data, kind = "session") {
    if (Array.isArray(data)) try {
      storage(kind).setItem(prefix + key, JSON.stringify({at:Date.now(),data}));
    } catch (_) {}
    return data;
  }
  function get(key, ttl, loader, kind = "session") {
    const cached = read(key, ttl, kind);
    if (cached !== null) return Promise.resolve(cached);
    const id = kind + ":" + key;
    if (!pending.has(id)) {
      pending.set(id, Promise.resolve().then(loader).then(data => {
        if (!Array.isArray(data)) throw new Error("Respuesta pública inválida");
        return write(key,data,kind);
      }).finally(() => pending.delete(id)));
    }
    return pending.get(id);
  }
  function monthKey(date = new Date()) {
    return date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-01";
  }
  function discovery(kind, url, key) {
    const mode = url ? "live" : "demo";
    const month = monthKey();
    const rpc = {top:"get_public_monthly_bestsellers",arrivals:"get_public_monthly_arrivals"}[kind];
    if (!rpc) return Promise.reject(new Error("Consulta desconocida"));
    return get(mode+":"+kind+":"+month,300000,async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(),10000);
      try {
        const response = await fetch(url ? url+"/rest/v1/rpc/"+rpc : "/data/s32-"+kind+".json",
          url ? {method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_month:month}),signal:controller.signal}
          : {signal:controller.signal});
        if (!response.ok) throw new Error("Consulta pública: HTTP "+response.status);
        return await response.json();
      } finally {clearTimeout(timeout);}
    });
  }
  window.PrivePublicCache = {read,write,get,monthKey,discovery};
})();
