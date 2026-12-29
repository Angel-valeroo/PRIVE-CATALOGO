# Sincronización Site S33

- Fecha: 2026-12-29
- Site privado: https://prive-s33-editorial-valero.selectmeringue8.chatgpt.site
- Rama de origen: claude/project-thread-qo09xa
- Rama GitHub de este snapshot: codex/site-s33-sync-2026-12-29
- Alcance: portal/distribuidor S35 actualizado, estilos S35 Fayucas, panel administrativo S35 y recursos de imágenes.
- Corrección posterior: se añadió `dist/IMAGES/` al checkout del Site, porque el portal S35 resuelve las imágenes relativas desde `IMAGES/Categoría/Clave.ext`.
- Commit interno del Site con la corrección: 056f7fc72081a21ec8f2dbbcf3e9ea699071e25f
- Estado: Site privado actualizado y desplegado correctamente.
- No se publicó producción, no se usó Netlify y no se migró Supabase.
- Límite: el Site valida pantallas y flujo de prueba; no demuestra integridad RLS ni transacciones reales.
