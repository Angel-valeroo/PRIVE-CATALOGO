# PRIVÉ — Archivo de traspaso actual para Claude

**Última actualización:** 29 de diciembre de 2026  
**Proyecto:** Catálogo PRIVÉ / S35 Fayucas  
**Propósito:** Este archivo es la fuente compacta de continuidad. Debe actualizarse al terminar cada tarea importante.

## Cómo continuar

1. Leer este archivo completo antes de modificar código.
2. Revisar la rama y el estado real del repositorio antes de asumir que algo está publicado.
3. No migrar datos demo ni ejecutar cambios destructivos en Supabase sin autorización explícita.
4. Mantener separadas las capas: demo visual, código del repositorio, migración SQL y producción.
5. Al terminar una tarea, actualizar este archivo con cambios, pruebas, bloqueadores y siguiente paso.

## Objetivo actual

Construir S35 “Fayucas” para PRIVÉ: puntos de venta habilitados para distribuidores, inventario central, inventario de consignación o propio, ventas, adeudos, abonos, resurtidos, entregas y pedidos mixtos, con seguridad real en Supabase y sin regresiones en catálogo, portal, admin ni reportes.

## Estado confirmado

- El panel visual S35 V6 es una demo independiente; muestra cifras ficticias y no está conectado a Supabase.
- Repositorio oficial: `Angel-valeroo/PRIVE-CATALOGO`.
- Rama de trabajo usada para la integración: `s35-fayucas-integracion-segura`.
- Avance del 29 de diciembre: rama `claude/project-thread-qo09xa`, commit `d3c022d`, creada sobre `s35-fayucas-integracion-segura` (`e61a1d1`). **Aún no está en GitHub:** el permiso de escritura fue rechazado (error 403). El commit completo está respaldado en los archivos del proyecto, `s35-2026-12-29/s35-reportes-y-migracion.bundle` y `.patch`.
- `main` sigue siendo la referencia de producción hasta que exista autorización de publicación.
- Proyecto Supabase oficial: `PRIVE-SISTEMA`, referencia `uqjrotqqquorsagwiara`.
- En Supabase no existen todavía tablas ni RPC de S35; por tanto, S35 aún no está operativo en producción.
- No publicar en `prive-s25-pruebas` sin confirmar que sea el hosting oficial.

## Trabajo ya realizado en la rama de trabajo

- Se preparó el contrato inicial SQL de S35 para funciones atómicas de agregar/editar renglones de fayuca.
- Se agregó en el editor del portal el destino de fayuca y su envío mediante RPC atómica.
- Se añadió estilo visual para los campos S35.
- Se actualizaron portal y admin para mostrar destinos de fayuca en pedidos confirmados cuando las RPC existan.
- Se agregó `docs/s35/REPORTS-CONTRACT.md` como contrato para PDFs/Excel futuros.
- Se actualizó `docs/s35/RELEASE-CHECKLIST.md` con el estado y las verificaciones necesarias.
- Las comprobaciones de sintaxis de `portal/portal.js` y `admin/admin.js` pasaron después de los cambios.
- La interfaz mantiene compatibilidad: si las RPC/tablas S35 aún no existen, captura el error y continúa mostrando el pedido normal.
- PDF y Excel individuales clasifican los renglones: Pedido habitual, Fayuca · Resurtido y Fayuca · Stock extra (no desplegado).
- Migración S35 reunida en un solo archivo, con reversión, ensayada en una base local desechable (no ejecutada en Supabase).

## Reglas comerciales que no deben cambiarse

- Fayuca es un permiso adicional de una cuenta de distribuidor; no es una cuenta separada.
- Cada fayuca usa una modalidad completa: consignación o inventario propio.
- Consignación: deuda de $250 MXN por pieza efectivamente vendida; admite pagos parciales.
- Inventario propio: caja inicial mínima de 30 piezas, liquidada a $200 MXN por pieza; resurtido posterior a $200 sin mínimo.
- Un pedido habitual y de fayuca puede confirmarse como un solo pedido, pero cada renglón conserva su origen.
- Fayuca se separa visualmente en resurtido y stock extra.
- Una muestra solo existe ligada al perfume padre del mismo aroma; no cuenta para meta ni deuda.
- El inventario físico central cambia al confirmar entrega, no al apartar.
- Toda operación debe ser idempotente y proteger contra inventario negativo, doble entrega, doble cobro y duplicación de reservas.

## Bloqueadores actuales

1. Faltan funciones para dar de alta y activar Fayucas y para capturar el stock central. Sin ellas, la migración deja S35 instalado pero vacío y sin forma de operarlo desde la interfaz.
2. Falta unir "marcar entregado" en admin con la recepción S35 y usar el archivado S35. El archivado actual se bloquea si el corte tiene unidades acreditadas a una Fayuca.
3. Dar a Claude acceso de escritura al repositorio en GitHub y subir la rama.
4. Falta ensayar la migración en un proyecto Supabase de pruebas (producción usa PostgreSQL 17; el ensayo local usó 16). Hoy solo existe el proyecto oficial; crear otro requiere autorización.
5. Ejecutar pruebas de extremo a extremo con admin, dos distribuidores, consignación, propio, pagos, sustituciones, apartado-entrega, muestras y recepciones parciales.
6. Confirmar hosting, dominio, respaldo y rollback antes de producción.

## Siguiente tarea recomendada

Preparar en los borradores las funciones de administración para alta/activación de Fayucas y captura de stock central, con pruebas en `tests/s35-db/`. Después, conectar "marcar entregado" con la recepción S35. El ensayo en un Supabase de pruebas espera autorización.

## Registro: 29 de diciembre de 2026, 09:15 (hora del centro de México)

### 1. Qué se hizo
- PDF y Excel individuales (`supabase/functions/generate-user-order-pdf` y `generate-user-order-excel`): secciones Pedido habitual, Fayuca · Resurtido y Fayuca · Stock extra, con subtotales, un solo folio y los mismos totales.
- `docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql` (se genera con `tools/build-s35-migration.sh` a partir de los borradores) y `docs/s35/PRIVE-S35-ROLLBACK.sql`.
- Defectos corregidos en los borradores SQL: una recepción revertida impedía volver a recibir; el dueño no podía leer sus reversiones; en un pedido reabierto se podía cambiar destino o aroma, o bajar la cantidad, de unidades ya recibidas.
- `tests/s28-v1-1-operational-ui.mjs` y `tests/s31-distributor-app.mjs` fallaban en la rama S35 porque no cargaban el selector de destino; corregidas.
- `tools/build-netlify-preview.sh` copia `s35-fayucas.css`. Se actualizaron `docs/s35/REPORTS-CONTRACT.md` y `docs/s35/RELEASE-CHECKLIST.md`.

### 2. Qué falta
- Funciones de administración para alta/activación de Fayucas y captura de stock central.
- Unir "marcar entregado" con la recepción S35 y usar el archivado S35 en admin.
- Ensayo en un Supabase de pruebas y pruebas de extremo a extremo en navegador e iPhone.
- Respaldo, hosting y autorización antes de producción.

### 3. Qué se decidió
Decisiones de Angel:
- No publicar ni migrar nada sin su autorización.
- Actualizar este documento al terminar cada tarea, con estos seis puntos, guardarlo en la rama de trabajo y entregarlo como descargable. Codex también lo usará para continuar.

Criterios técnicos que tomó Claude y que Angel puede cambiar:
- Un pedido sin Fayuca conserva el documento igual al de `main`.
- Si S35 existe y el destino de un renglón no puede comprobarse, no se genera el documento.
- Los reportes de proveedor y de etiquetado siguen igual, sin indicar destino.
- La reversión de la migración se niega si ya hay registros S35.

### 4. Qué pruebas se realizaron
- `tests/s35-reports.mjs`: pasó. Ejecuta las funciones reales con datos ficticios y lee los PDF/Excel generados. Requiere `S35_MODULES=<carpeta con pdf-lib, xlsx-js-style y typescript>`.
- `bash tests/s35-migration-local.sh`: pasaron 56 comprobaciones en PostgreSQL 16 local y desechable.
- Todas las pruebas `tests/*.mjs`, la simulación de 12 reglas y la sintaxis de portal y admin: pasaron.
- **No ejecutadas:** funciones desplegadas en Supabase, PostgreSQL 17, sesiones reales, navegador, iPhone Safari y `tests/s28-delivery-units.sql`.

### 5. Qué errores o bloqueadores existen
- GitHub rechazó la subida de la rama (error 403): Claude no tiene permiso de escritura. Respaldo en los archivos del proyecto, carpeta `s35-2026-12-29`.
- El archivado actual de cortes se bloqueará si el corte tiene unidades acreditadas a una Fayuca.
- No se comparó el código de `main` con la versión activa de las funciones PDF/Excel en Supabase; hacerlo antes de desplegar.
- Solo existe el proyecto Supabase oficial; crear uno de pruebas requiere autorización. El oficial se consultó solo en lectura (estructura, permisos y definiciones), sin leer pedidos ni clientes.

### 6. Cuál es el siguiente paso exacto
1. Dar acceso de escritura en GitHub y subir `claude/project-thread-qo09xa`. Para continuar sin ese acceso, en un clon del repositorio: `git fetch origin s35-fayucas-integracion-segura` y luego `git fetch s35-reportes-y-migracion.bundle HEAD:claude/project-thread-qo09xa`.
2. Crear `docs/s35/fayucas-admin-draft.sql` con las funciones de alta/activación de Fayucas y captura de stock central, solo para administrador e idempotentes; agregarlo a `tools/build-s35-migration.sh`, a la reversión y a `tests/s35-db/03-pruebas.sql`.

**Publicación:** no publicado, no desplegado y no migrado.

## Registro de la actualización anterior

- Se estableció este archivo como documento canónico de continuidad para Claude.
- Se documentó que S35 está en fase de integración segura y todavía no existe en el esquema productivo.
- Se dejó explícito el siguiente paso: reportes PDF/Excel de prueba y luego migración SQL revisada.

## Historial: contenido reemplazado el 29 de diciembre de 2026

Se conserva como referencia; lo vigente está en las secciones de arriba.

### Bloqueadores anteriores

1. Diseñar y revisar el esquema real de Supabase: fayucas, inventarios, movimientos, partidas, apartados, ventas, liquidaciones, abonos y entregas.
2. Implementar RLS y funciones transaccionales con autorización por perfil y actor.
3. Integrar PDF y Excel para pedidos mixtos y reportes, respetando el contrato de `docs/s35/REPORTS-CONTRACT.md`.

### Siguiente tarea anterior (reportes hechos; migración ensayada solo en local)

Integrar primero la clasificación de renglones S35 en los reportes PDF/Excel de prueba, sin publicarla todavía. Después preparar la migración SQL revisada y probarla en un proyecto/base de pruebas aislada.

## Formato obligatorio para futuras actualizaciones

Al cerrar cada tarea y antes de responder a Angel, agregar un registro con estos seis puntos:

1. Qué se hizo.
2. Qué falta.
3. Qué se decidió.
4. Qué pruebas se realizaron.
5. Qué errores o bloqueadores existen.
6. Cuál es el siguiente paso exacto.

Guardar este archivo en la rama de trabajo (raíz del repositorio) y entregarlo también como descargable. No eliminar información anterior importante. Incluir además:

- Fecha y hora.
- Qué se cambió y en qué archivos/rama.
- Qué pruebas pasaron y cuáles no se pudieron ejecutar.
- Riesgos o bloqueadores nuevos.
- Siguiente paso exacto.
- Si hubo publicación, indicar URL, commit y alcance; si no, escribir claramente “no publicado”.
