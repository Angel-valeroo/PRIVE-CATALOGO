# PRIVÉ S24 V1 · Descubre lo nuevo + eliminar del catálogo

## Descubre lo nuevo
- Nuevo acceso en Home junto a Ayúdame a elegir, Top más vendidos y Explorar catálogo.
- Nueva ruta `/nuevos/`.
- Muestra todos los perfumes activos creados durante el mes actual, sin límite.
- Filtros Todos / Caballero / Dama / Unisex.
- Cada tarjeta abre la ficha normal del catálogo.
- No expone claves privadas.

## Eliminar del catálogo
- Admin > Catálogo incorpora `Eliminar del catálogo`.
- Es una baja lógica (`active=false`), no un borrado físico.
- Desaparece de catálogo/portal pero conserva pedidos históricos, claves y reportes anteriores.
- Admin puede filtrar `Fuera del catálogo` y restaurar el perfume.

## Instalación
1. Ejecutar `sql/PRIVE-S24-V1-NUEVOS-MES-ELIMINAR-CATALOGO.sql`.
2. Reemplazar archivos del parche.
3. Commit + Push.
4. Probar `/nuevos/` y una baja/restauración con un perfume de prueba.
