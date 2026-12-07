# PRIVÉ S25 V1 · Optimización de egress

## Objetivo
Reducir fuertemente el consumo de Supabase sin cambiar el diseño, pedidos, cortes, PDF/Excel ni las reglas del catálogo.

## Cambios
- Las 74 imágenes actuales de `perfume-images` pasan de `no-cache` a caché de navegador de 1 año.
- Las nuevas imágenes que sube Admin se guardan con `Cache-Control: max-age=31536000`.
- Cuando una imagen se reemplaza, Admin guarda una URL con `?v=<timestamp>` para evitar que el navegador muestre una versión vieja.
- El catálogo público usa `get_public_catalog_lean()`: mantiene identidad, estado e imagen, pero deja de enviar ~1 MB de perfiles JSON desde Supabase en cada carga.
- Los perfiles olfativos enriquecidos se sirven desde `data/prive-profiles-public.json`, archivo estático sanitizado sin claves privadas, IDs heredados ni rutas de imagen.
- La precarga de imágenes del catálogo es menos agresiva: menor margen y menos descargas simultáneas en móvil.
- `tools/build-production.mjs` regenera automáticamente el bundle público sanitizado.

## Medición al preparar S25
- Catálogo activo: 615 perfumes.
- RPC anterior aproximado: 951 kB por respuesta.
- RPC ligero S25 aproximado: 79 kB por respuesta.
- Storage `perfume-images`: 74 objetos / ~19 MB.
- Antes de S25: 74/74 objetos con `cacheControl = no-cache`.
- Después de aplicar S25 en Supabase: 74/74 con `max-age=31536000`.

## Archivos frontend
- `app.js`
- `index.html`
- `admin/admin.js`
- `admin/index.html`
- `data/prive-profiles-public.json`
- `tools/build-production.mjs`

## Base de datos
- `sql/PRIVE-S25-V1-OPTIMIZACION-EGRESS.sql`

La parte SQL ya fue aplicada y verificada en producción el 7-dic-2026. El archivo se incluye para que el repositorio conserve la misma versión que la base real.
