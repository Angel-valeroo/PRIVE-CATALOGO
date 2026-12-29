# Plan de lanzamiento de Fayucas (S35)

29 de diciembre de 2026 · Borrador para revisión de Angel. **No autoriza publicar ni migrar.**

El lanzamiento son cuatro pasos en este orden: respaldo, base de datos, reportes y páginas. Después se activa una sola Fayuca piloto. Hasta registrar el primer dato de Fayuca, todo se puede deshacer sin perder pedidos.

## Antes de empezar

| Punto | Estado |
| --- | --- |
| Autorización de Angel, con fecha y hora | Pendiente |
| Hosting: GitHub Pages publica `main` en www.perfumeriaprive.com | Confirmado en GitHub: último despliegue `cf56861`, 21 de diciembre |
| Reglas y permisos de producción comparados con las pruebas | Hecho el 29 de diciembre, solo lectura |
| Demo S35 en iPhone | Aprobada por Angel. Usa datos locales: no prueba las pantallas reales |
| Pantallas reales en iPhone | Pendiente. Se prueban en los pasos 4 y 5 |
| Respaldo reciente visible en Supabase | Pendiente. Lo confirma Angel en el paso 1 |
| Distribuidor piloto y su modalidad (consignación o propio) | Lo decide Angel |
| Conteo físico del almacén central | Lo prepara Angel para el paso 5 |

Conviene elegir un horario tranquilo, lejos del cierre de un corte y sin entregas en proceso.

## Paso 1. Respaldo

1. En Supabase, abrir PRIVE-SISTEMA, Database, Backups. Confirmar que existe un respaldo de las últimas 24 horas y anotar su hora.
2. Descargar además una copia propia con `supabase db dump` (roles, esquema y datos). Contiene datos de clientes: se guarda en privado, nunca en GitHub ni en el chat.
3. Anotar la versión publicada: páginas `cf56861`, `generate-user-order-pdf` versión 5 y `generate-user-order-excel` versión 6.

**Continuar solo si:** el respaldo diario y la copia propia existen y la copia no está vacía.

## Paso 2. Base de datos

1. Confirmar que el archivo aprobado no cambió: `docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql`, SHA-256 `e40625399350609e6963e0c53708f12c11253c5087829c3d1ecb00bba8bbfe0a`.
2. Ejecutarlo completo, una sola vez, en el SQL Editor de PRIVE-SISTEMA. Es una sola transacción: si algo falla, no queda nada aplicado.
3. Comprobar la instalación:

```sql
select
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 's35\_%') as tablas,
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 's35\_%' and relrowsecurity) as con_rls,
 (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 's35\_%') as funciones,
 (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 's35\_%' and has_function_privilege('anon',oid,'execute')) as abiertas_sin_sesion,
 (select count(*) from pg_trigger where not tgisinternal and tgname like 's35\_%') as triggers;
```

**Continuar solo si:** el resultado es 14, 14, 23, 0 y 5, y la página actual sigue abriendo pedidos y entregas. Las páginas publicadas hoy se probaron en local con S35 instalado y funcionan igual.

## Paso 3. Reportes

1. Publicar `generate-user-order-pdf` y `generate-user-order-excel` desde la versión aprobada, con `--no-verify-jwt`. Es la configuración actual: estas funciones comprueban la sesión por su cuenta.
2. Descargar el PDF y el Excel de un pedido confirmado que ya exista.

**Continuar solo si:** ambos se descargan con el formato de siempre. Las secciones de Fayuca aparecen solo en pedidos que tengan renglones de Fayuca. Los reportes de proveedor y etiquetado no cambian.

## Paso 4. Páginas

1. Crear en `main` un solo commit con estos seis archivos: `admin/index.html`, `admin/admin.js`, `admin/fayucas-s35.html`, `portal/index.html`, `portal/portal.js` y `portal/s35-fayucas.css`. Así se revierte de una vez, y el traspaso y los documentos internos no se publican en el sitio.
2. Esperar a que GitHub Pages termine y abrir el sitio en el iPhone de Angel.
3. Revisar sin guardar nada: catálogo público, inicio de sesión, un pedido, entregas y menú, Fayucas. El panel debe abrir en ceros.
4. Entrar como distribuidor: el portal debe verse como siempre, sin "Mi Fayuca".

**Continuar solo si:** no hay errores ni diferencias en pedidos y entregas normales.

## Paso 5. Fayuca piloto

Aquí empiezan los datos reales. Desde el primer registro ya no se puede desinstalar S35 con el archivo de reversión.

1. Dar de alta una sola Fayuca y capturar el stock central contado.
2. El distribuidor agrega un perfume con destino Fayuca y confirma el pedido.
3. Revisar el PDF y el Excel de ese pedido: el renglón debe salir en su sección.
4. Marcar la entrega. El stock central debe bajar y el de la Fayuca subir la misma cantidad.
5. Registrar la primera venta real desde el iPhone del distribuidor. En consignación, el adeudo sube $250 por pieza.
6. Registrar el primer abono real y comprobar el adeudo.
7. Entrar con otro distribuidor: no debe ver nada de la Fayuca piloto.

**Ampliar solo si:** el inventario y los adeudos coinciden con lo físico durante una semana. El plazo es una propuesta y Angel puede cambiarlo.

## Cómo revertir

| Momento | Qué hacer | Qué se pierde |
| --- | --- | --- |
| Falla el paso 2 | Nada: la transacción se cancela sola | Nada |
| Pasos 2 a 4, sin registros de Fayuca | Revertir el commit de páginas, volver a publicar los dos reportes de `cf56861` con `--no-verify-jwt` y ejecutar `docs/s35/PRIVE-S35-ROLLBACK.sql` | Nada. En local dejó la base idéntica |
| Paso 5, falla de una pantalla | Suspender la Fayuca en el panel y corregir. La suspensión detiene ventas y entregas, y permite abonos, devoluciones y anulaciones | Nada |
| Paso 5, falla grave | Suspender las Fayucas y corregir hacia adelante. No borrar registros. Mientras haya entregas de Fayuca pendientes, conservar las páginas nuevas: las anteriores no pueden marcarlas | Nada |
| Daño a los datos | Restaurar el respaldo, solo como último recurso y con autorización de Angel | Los pedidos y cambios posteriores al respaldo. El sistema no está disponible mientras se restaura |

El archivo de reversión se niega a ejecutarse si ya hay registros de Fayuca. Es intencional.

## Límites conocidos al lanzar

- Devolver piezas de inventario propio y corregir un abono mal registrado todavía requieren conciliación manual.
- El panel de Fayucas deja de calcular al llegar a 1,000 registros en cualquiera de sus listas. No afecta al piloto, pero hay que paginarlo antes de crecer.
- No hay pantalla para enviar stock a una Fayuca sin pedido.
- Las pruebas de permisos y operaciones simultáneas se hicieron en un Supabase local, no con la red ni el volumen reales.

## Qué falta para autorizar

Angel define la fecha, el distribuidor piloto y su modalidad. La autorización debe decir qué cubre: pasos 1 a 4, o también el piloto.

Fuentes: [respaldos de Supabase](https://supabase.com/docs/guides/platform/backups), consultado el 29 de diciembre de 2026. Los respaldos diarios del plan Pro se conservan 7 días.
