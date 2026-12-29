# Plan de lanzamiento de Fayucas (S35)

> **Histórico.** El lanzamiento inicial ya se hizo (`8351821`). Para publicar el diseño aprobado, seguir el registro de las 12:55 en `PRIVE_TRASPASO_ACTUAL_CLAUDE.md`: solo archivos del sitio, sin migración.

29 de diciembre de 2026 · Borrador para revisión de Angel. **No autoriza publicar ni migrar.**

El lanzamiento son cuatro pasos en este orden: respaldo, base de datos, reportes y páginas. Después se activa una sola Fayuca piloto. Hasta registrar el primer dato de Fayuca, todo se puede deshacer sin perder pedidos.

## Quién lo ejecuta

**ChatGPT/Codex hace los lanzamientos. Claude solo los hace si Angel se lo pide.** Decisión de Angel, 29 de diciembre: "chat gpt es el que hara los lanzamientos a menos de que yo te lo pida". Esa regla dice quién ejecuta; no autoriza ningún paso. Antes de empezar debe existir un mensaje de Angel que autorice este plan y diga qué pasos cubre.

Accesos que necesita quien ejecute:

| Acceso | Para qué | Si no lo tiene |
| --- | --- | --- |
| Escritura en `main` de `Angel-valeroo/PRIVE-CATALOGO` | Paso 4 | Dejar la rama lista y pedir a Angel que la una |
| Supabase PRIVE-SISTEMA (`uqjrotqqquorsagwiara`): Backups y SQL Editor | Pasos 1 y 2 | Angel lo hace en el panel con estas instrucciones |
| Supabase CLI con sesión iniciada; Docker para `db dump` | Pasos 1 y 3 | No seguir sin la copia propia ni los reportes |
| Cuenta de administración, una de distribuidor y un iPhone | Pasos 4 y 5 | Lo revisa Angel |

Ninguna contraseña, clave ni cadena de conexión se escribe en GitHub, en el traspaso ni en un chat.

Reglas al ejecutar: seguir el orden; no pasar de una comprobación que falle; no improvisar cambios en producción. Al terminar cada paso, anotar en el traspaso la hora, el resultado y quién lo hizo.

### Preparación

La versión aprobada es el commit `f18b9f1` de `claude/project-thread-qo09xa`. Los commits posteriores que solo cambien documentos no la modifican. Si cambia código o SQL, repetir las pruebas y actualizar este plan antes de lanzar.

```bash
git fetch origin
git rev-parse origin/main      # debe empezar con cf56861
git diff --stat f18b9f1 origin/claude/project-thread-qo09xa -- admin portal supabase docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql docs/s35/PRIVE-S35-ROLLBACK.sql   # debe salir vacío
git switch --detach f18b9f1
sha256sum docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql docs/s35/PRIVE-S35-ROLLBACK.sql
# e40625399350609e6963e0c53708f12c11253c5087829c3d1ecb00bba8bbfe0a  migración
# ae5ce979e2af35b8afa2a145d7e7b676672938caa0a62bdc39bc3e40107f1701  reversión
```

Si `main` ya no está en `cf56861`, detenerse: hay cambios que este plan no revisó.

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

```bash
# Requiere Supabase CLI 3.6.0 o posterior. CONEXION: botón Connect del panel de Supabase.
# Ejecutar fuera de la carpeta del repositorio.
supabase db dump --remote="$CONEXION" -f roles.sql --role-only
supabase db dump --remote="$CONEXION" -f esquema.sql
supabase db dump --remote="$CONEXION" -f datos.sql --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes -x storage.buckets_analytics
```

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

1. Publicar solo `generate-user-order-pdf` y `generate-user-order-excel`, desde el commit `f18b9f1`. `--no-verify-jwt` mantiene la configuración actual: estas funciones comprueban la sesión por su cuenta.

```bash
supabase functions deploy generate-user-order-pdf --project-ref uqjrotqqquorsagwiara --no-verify-jwt
supabase functions deploy generate-user-order-excel --project-ref uqjrotqqquorsagwiara --no-verify-jwt
```

2. Descargar el PDF y el Excel de un pedido confirmado que ya exista.

**Continuar solo si:** ambos se descargan con el formato de siempre. Las secciones de Fayuca aparecen solo en pedidos que tengan renglones de Fayuca. Los reportes de proveedor y etiquetado no cambian.

## Paso 4. Páginas

1. Crear en `main` un solo commit con estos seis archivos: `admin/index.html`, `admin/admin.js`, `admin/fayucas-s35.html`, `portal/index.html`, `portal/portal.js` y `portal/s35-fayucas.css`. Así se revierte de una vez, y el traspaso y los documentos internos no se publican en el sitio. No unir la rama completa.

```bash
git switch -c lanzamiento-s35 origin/main
git checkout f18b9f1 -- admin/index.html admin/admin.js admin/fayucas-s35.html portal/index.html portal/portal.js portal/s35-fayucas.css
git status --short        # exactamente seis archivos
git commit -m "S35: lanzamiento de Fayucas"
git push origin lanzamiento-s35:main   # solo con la autorización de Angel
```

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

Comandos para los pasos 2 a 4, en este orden:

```bash
# 1. Páginas
git fetch origin && git switch -C revertir-s35 origin/main
git revert --no-edit <commit de "S35: lanzamiento de Fayucas">
git push origin revertir-s35:main
# 2. Reportes anteriores
git switch --detach cf56861
supabase functions deploy generate-user-order-pdf --project-ref uqjrotqqquorsagwiara --no-verify-jwt
supabase functions deploy generate-user-order-excel --project-ref uqjrotqqquorsagwiara --no-verify-jwt
# 3. Base: ejecutar docs/s35/PRIVE-S35-ROLLBACK.sql (de f18b9f1) completo en el SQL Editor
```

Después, la consulta del paso 2 debe dar 0 en las cinco columnas.

El archivo de reversión se niega a ejecutarse si ya hay registros de Fayuca. Es intencional.

## Límites conocidos al lanzar

- Devolver piezas de inventario propio y corregir un abono mal registrado todavía requieren conciliación manual.
- El panel de Fayucas deja de calcular al llegar a 1,000 registros en cualquiera de sus listas. No afecta al piloto, pero hay que paginarlo antes de crecer.
- No hay pantalla para enviar stock a una Fayuca sin pedido.
- Las pruebas de permisos y operaciones simultáneas se hicieron en un Supabase local, no con la red ni el volumen reales.

## Qué falta para autorizar

Angel define la fecha, el distribuidor piloto y su modalidad. Después se lo pide a ChatGPT/Codex. La autorización debe decir qué cubre: pasos 1 a 4, o también el piloto.

Fuentes: [respaldos de Supabase](https://supabase.com/docs/guides/platform/backups), consultado el 29 de diciembre de 2026. Los respaldos diarios del plan Pro se conservan 7 días.
