# PRIVÉ — Archivo de traspaso actual para Claude y Codex

**Última actualización:** 29 de diciembre de 2026  
**Proyecto:** Catálogo PRIVÉ / S35 Fayucas  
**Propósito:** Este archivo es la fuente compacta de continuidad. Debe actualizarse al terminar cada tarea importante.

> **Rama de trabajo actual: `claude/project-thread-qo09xa`.** No trabajar sobre `main` ni sobre `s35-fayucas-integracion-segura`, que quedó como base anterior.
>
> **Codex y Claude:** empezar siempre por la copia de este archivo que está en esa rama (`git fetch origin` y luego `git switch claude/project-thread-qo09xa` y `git pull`). Una copia adjunta en un chat o descargada antes puede estar atrasada. Agregar un registro nuevo sin reemplazar los que ya existen.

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
- Rama de trabajo actual: `claude/project-thread-qo09xa`.
- Rama base anterior de la integración (ya no se trabaja en ella): `s35-fayucas-integracion-segura`.
- Avance del 29 de diciembre: rama `claude/project-thread-qo09xa`, primer commit `d3c022d`, creada sobre `s35-fayucas-integracion-segura` (`e61a1d1`). Subida a GitHub; continuar desde esta rama. No se fusionó con `s35-fayucas-integracion-segura` ni con `main`.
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
- Alta de Fayucas, captura de stock central y entregas conectadas al inventario, con sus pantallas de administración (no desplegado).
- Pantalla "Mi Fayuca" del distribuidor, abonos y devolución de piezas no vendidas (no desplegado).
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

1. Falta ensayar la migración en un proyecto Supabase de pruebas (producción usa PostgreSQL 17; el ensayo local usó 16). Hoy solo existe el proyecto oficial; crear otro requiere autorización de Angel.
2. Faltan pruebas con sesiones reales de admin y dos distribuidores, y en Safari de iPhone.
3. Sin función todavía: corregir una venta registrada por error, y conciliar el pago al devolver piezas de inventario propio (las reglas las decide Angel).
4. El panel de Fayucas aún no tiene enlace en el menú de administración; se abre en `/admin/fayucas-s35.html`. Tampoco hay pantalla para mandar stock directo a una Fayuca sin pedido (`s35_admin_transfer_stock` existe).
5. Confirmar hosting, dominio, respaldo y rollback antes de producción.

## Siguiente tarea recomendada

Pedir a Angel autorización para crear un proyecto Supabase de pruebas, aparte de producción, y ensayar ahí la migración, la reversión y el flujo completo con sesiones reales y datos sintéticos.

## Registro: 29 de diciembre de 2026, 09:44 (commits de Codex, "Mi Fayuca", abonos y devoluciones)

### 1. Qué se hizo
- La PC de Angel exportó los seis commits de `codex/s35-local` a `codex-s35-local-6-commits.patch` (archivos del proyecto, SHA-256 `da0af008…dcf89da`). Se aplicaron sobre `e61a1d1` en una copia temporal y se compararon con esta rama.
- **Ya estaba resuelto aquí:** volver a recibir tras una reversión, varios apartados por partida, lectura de reversiones, cambio de destino con piezas recibidas y apartados ligados a otra partida.
- **Faltaba y se integró:** (a) un destino vacío al agregar guardaba el perfume como habitual sin avisar; ahora se rechaza; (b) pasar un renglón de Fayuca a habitual con más de una muestra fallaba; (c) el candado de piezas recibidas ya no depende de la etiqueta; (d) repetir la clave de una recepción revertida da error; (e) índice de recepciones por partida. Los defectos (a) y (b) se reprodujeron con el borrador anterior.
- **Portal, "Mi Fayuca"** (Mi cuenta y menú; solo aparece si el distribuidor tiene Fayuca): existencias, adeudo, vender, apartar, liberar y movimientos recientes.
- **Administración** (`admin/fayucas-s35.html`): registrar abonos y devolver piezas no vendidas al stock central.
- SQL nuevo: `docs/s35/fayucas-returns-draft.sql` (`s35_returns`, `s35_admin_return_stock`, `s35_my_fayuca_summary`), incluido en la migración y la reversión.

### 2. Qué falta
- Lo indicado en "Bloqueadores actuales".

### 3. Qué se decidió
- Angel eligió "Comparar y luego seguir": integrar lo que faltara de Codex y construir "Mi Fayuca", abonos y devoluciones, sin publicar ni migrar.
- Criterios de Claude, por confirmar: la devolución la registra administración cuando ya tiene las piezas y no cambia el adeudo; se permite con la Fayuca suspendida; no se permite en inventario propio. Vender pide confirmación. Una Fayuca suspendida ve su información, pero no vende ni aparta.
- No se fusionaron los commits de Codex: se integró su contenido. `codex/s35-local` queda como referencia; Codex debe continuar en `claude/project-thread-qo09xa`.

### 4. Qué pruebas se realizaron
- `S35_UI=1 bash tests/s35-migration-local.sh`: aprobado, 111 comprobaciones de base de datos (PostgreSQL 16 local) y 8 recorridos en Chromium con tamaño de móvil. Incluye reintento tras perder la respuesta en venta y abono sin duplicar, permisos entre distribuidores y el sistema sin S35 instalado.
- Los 17 `tests/*.mjs` aprobados, incluidos reportes PDF/Excel.
- **No ejecutadas:** Supabase real, PostgreSQL 17, sesiones reales, Safari de iPhone, recepción y reversión simultáneas.

### 5. Qué errores o bloqueadores existen
- Ningún error conocido abierto en lo construido. Ver "Bloqueadores actuales".
- La base local agrega la columna `perfumes.profile_status` como texto, porque el portal la lee.

### 6. Cuál es el siguiente paso exacto
- El de "Siguiente tarea recomendada": autorización de Angel para el proyecto de pruebas. Sin ella, se puede avanzar en el enlace del menú y en la corrección de ventas.

**Publicación:** no publicado, no desplegado y no migrado.

## Registro: 29 de diciembre de 2026, 09:35 (índice de PRIVÉ en la PC de Angel)

### 1. Qué se hizo
- Se indexó PRIVÉ con codebase-memory-mcp desde la rama `claude/project-thread-qo09xa`, commit `233f53872f3208f2e22ef14b31881641e1633ab2`. No se usó `main`.
- Se creó una copia nueva para ello: `Desktop\PRIVE_S35_Codex_Claude\Trabajo\PRIVE-qo09xa` (dentro de OneDrive). Las carpetas `Trabajo\Claude` y `Trabajo\Codex` no se tocaron.

### 2. Qué falta
- Decidir qué hacer con seis commits locales de Codex (ver punto 5).
- Volver a indexar cuando avance la rama; la actualización automática no está activa para esta copia.

### 3. Qué se decidió
- Decisión de Angel: indexar esa rama y no `main`.
- Criterio de Claude: usar una copia aparte, porque las otras dos están en ramas propias (`claude/s35-revision` y `codex/s35-local`) y sus reglas piden no cambiarlas.

### 4. Qué pruebas se realizaron
- El índice quedó en estado `ready`: 1,286 archivos, 47,548 nodos y 51,422 relaciones. Omitió 631 archivos por diseño, como imágenes.
- El commit local coincidió con el de GitHub al terminar. Una búsqueda de `s35_admin_save_fayuca` encontró resultados en 6 lugares.
- **No ejecutada:** consulta desde una sesión de Claude o Codex; se probó con la línea de comandos.

### 5. Qué errores o bloqueadores existen
- Análisis incompleto en 41 archivos y casi nulo en 8 SQL, entre ellos `fayucas-admin-draft.sql`, `fayucas-delivery-draft.sql`, `fayucas-reversal-draft.sql` y `fayucas-transfers-draft.sql`. Leerlos directamente.
- La rama local `codex/s35-local` (`0f47e2b`) tiene seis commits que no están en `claude/project-thread-qo09xa`: `bbe031c`, `ba77f19`, `54dab74`, `3e23313`, `b8e347f` y `0f47e2b`. Tratan reversiones, reservas y permisos en los borradores SQL. No se ha comparado si la rama actual ya resuelve lo mismo.
- El error `EPERM` del entorno Linux de Codex sigue igual; este índice solo existe en la PC.

### 6. Cuál es el siguiente paso exacto
- Comparar esos seis commits con los borradores de la rama actual antes de seguir modificando el SQL.
- Después, la "Siguiente tarea recomendada" ("Mi Fayuca" y abonos).

**Publicación:** no publicado, no desplegado y no migrado. No se modificó el código de PRIVÉ.

## Registro de Codex: 29 de diciembre de 2026, después de las 09:25 (herramientas en el entorno Linux de Codex)

Tarea ajena al código de PRIVÉ. Codex la escribió sobre una versión anterior de este archivo; aquí se incorporó solo lo nuevo. Lo que esa copia daba por pendiente (PDF/Excel y migración SQL) ya está hecho en la rama, según los registros de S35. Este entorno es distinto de la PC de Angel.

### 1. Qué se hizo
- **Caveman** para Codex, en alcance global de su entorno: 22 skills, entre ellas `caveman`, `ultracave`, `megacave`, `investigate-first`, `safe-refactor`, `surgical-patch` y `verify-and-stop`.
- **RTK 1.4.0** en `/home/agent/.local/bin/rtk`.
- **codebase-memory-mcp 0.13.0** en `/home/agent/.local/bin/codebase-memory-mcp` y su skill en `/home/agent/.agents/skills/codebase-memory/SKILL.md`.
- Clonó el repositorio y cambió a `claude/project-thread-qo09xa`, commit `856a872`.

### 2. Qué falta
- Activar en Codex el hook de RTK y la configuración MCP, instrucciones, agentes (Scout, Verify y Auditor) y hooks de codebase-memory.
- Indexar el proyecto desde ese entorno.

### 3. Qué se decidió
- La rama que debe indexarse es `claude/project-thread-qo09xa`, no `main`.
- Caveman solo acorta las respuestas: no cambia reglas comerciales ni autoriza publicaciones.
- No dar por activos en ese entorno el hook de RTK ni el servidor MCP y los hooks de codebase-memory hasta completar su configuración.

### 4. Qué pruebas se realizaron
- `rtk gain` confirmó el binario correcto; aún sin datos de ahorro.
- Verificó la rama, el commit y la presencia de los documentos y pruebas S35.
- **Falló:** la indexación con codebase-memory.

### 5. Qué errores o bloqueadores existen
- `/home/agent/.codex`, incluido `config.toml`, es de solo lectura en ese entorno: impide activar las integraciones globales.
- La indexación falla con `EPERM`: el entorno no permite crear los sockets del daemon, ni con un `CBM_RUNTIME_DIR` privado.

### 6. Cuál es el siguiente paso exacto
- Herramientas: indexar `claude/project-thread-qo09xa` en un entorno que permita esos sockets. Angel ya lo pidió para su PC; el resultado se registrará aparte.
- PRIVÉ: sigue vigente la "Siguiente tarea recomendada" ("Mi Fayuca" y abonos).

**Publicación:** no publicado, no desplegado y no migrado. No se modificó el código de PRIVÉ.

## Registro: 29 de diciembre de 2026, 09:25 (herramientas en la PC de Angel)

Tarea ajena al código de PRIVÉ: no cambia el catálogo, S35 ni la "Siguiente tarea recomendada".

### 1. Qué se hizo
- **RTK 1.4.0**, conectado solo a Claude Code: resume la salida de los comandos para gastar menos tokens. Se instaló con `winget install rtk-ai.rtk` y `rtk init -g --agent claude`.
- **codebase-memory-mcp 0.13.0**, conectado a Claude Code y a Codex: índice local del código para consultar funciones y dependencias. Se instaló con su `install.ps1 --skip-config` y luego `install --skip-binary --clients=claude,codex`.
- Cambios en la PC: `.claude/settings.json`, `.claude/CLAUDE.md`, `.claude/RTK.md`, `.claude.json`, `.codex/config.toml`, `.codex/AGENTS.md`, más una skill y tres agentes para cada programa.
- Respaldos: `.claude/backups/settings.json.antes-de-rtk` y `.claude/backups/antes-de-codebase-memory/`.

### 2. Qué falta
- Cerrar por completo y volver a abrir Claude y Codex.
- En Codex, escribir `/hooks` y aprobar los de codebase-memory-mcp.
- Indexar PRIVÉ: no hay ningún proyecto indexado y la indexación automática está apagada.

### 3. Qué se decidió
- Decisiones de Angel: RTK solo en Claude Code; codebase-memory-mcp en Claude Code y Codex.
- Criterios de Claude: telemetría de RTK desactivada; no se configuró VS Code, que el instalador también detectó.

### 4. Qué pruebas se realizaron
- RTK: el gancho convierte `git status` en `rtk git status` y `rtk gain` muestra el panel de ahorro.
- codebase-memory-mcp: `claude mcp list` lo muestra conectado y `codex mcp list` lo muestra habilitado. Indexó una copia temporal de la rama de trabajo (1,286 archivos); ese índice de prueba se borró.
- **No ejecutadas:** ambas herramientas dentro de sesiones ya reiniciadas de Claude y Codex.

### 5. Qué errores o bloqueadores existen
- RTK solo cubre comandos de Bash, no los de PowerShell. Si una salida resumida resulta inservible, repetir con `rtk bypass <comando>`.
- El índice no pudo analizar bien varios SQL, entre ellos borradores de `docs/s35/`; leer esos archivos directamente.
- La PC no tiene sesión de GitHub para `git push`; este registro se preparó ahí y se subió a la rama desde el hilo de S35.

### 6. Cuál es el siguiente paso exacto
- Herramientas: reiniciar Claude y Codex, aprobar `/hooks` en Codex y pedir "indexa este proyecto" dentro de la carpeta de PRIVÉ.
- PRIVÉ: sigue vigente la "Siguiente tarea recomendada" ("Mi Fayuca" y abonos).

**Publicación:** no publicado, no desplegado y no migrado.

## Registro: 29 de diciembre de 2026, 09:20 (hora del centro de México)

### 1. Qué se hizo
- **Alta de Fayucas:** `s35_admin_save_fayuca` y formulario en `admin/fayucas-s35.html` para crear, editar, activar o suspender.
- **Stock central:** `s35_admin_record_central_stock` y formulario para registrar entradas o un conteo físico, con bitácora en `s35_central_entries`.
- **Entregas:** `s35_admin_set_delivery_units` marca la entrega y mueve el inventario en una sola operación. Regresar a pendientes devuelve las piezas a central y restaura los apartados. `admin/admin.js` la usa, identifica los renglones de Fayuca y archiva con la función S35.
- Borradores nuevos: `docs/s35/fayucas-admin-draft.sql` y `docs/s35/fayucas-delivery-sync-draft.sql`. Se regeneró `PRIVE-S35-MIGRACION-REVISADA.sql` y se actualizó `PRIVE-S35-ROLLBACK.sql`.
- Las funciones de recepción y reversión quedaron internas: solo se usan a través de las entregas.

### 2. Qué falta
- Pantalla del distribuidor (existencias, apartar, vender) y registro de abonos en administración.
- Devolución de piezas no vendidas y conciliación de pagos de inventario propio.
- Enlace al panel de Fayucas desde el menú de administración; hoy se abre en `/admin/fayucas-s35.html`.
- Ensayo en un Supabase de pruebas, iPhone Safari, respaldo, hosting y autorización.

### 3. Qué se decidió
Decisión de Angel:
- Avanzar con las tres partes (alta, stock central y entregas) en la rama de trabajo, con pruebas locales, sin publicar ni migrar.

Criterios técnicos que tomó Claude y que Angel puede cambiar:
- Sin stock central suficiente, una entrega de Fayuca no se puede marcar; primero hay que capturar la entrada.
- La modalidad no cambia una vez que la Fayuca tiene movimientos.
- Una Fayuca suspendida no vende ni recibe, pero sí puede abonar su adeudo.
- La entrega de inventario propio exige la referencia del pago a $200 por pieza y respeta la primera caja de 30.
- Pedidos habituales y muestras no mueven el stock central.

### 4. Qué pruebas se realizaron
- `bash tests/s35-migration-local.sh`: pasaron 89 comprobaciones en PostgreSQL 16 local y desechable.
- `S35_UI=1 bash tests/s35-migration-local.sh`: pasaron además los cuatro recorridos en Chromium con tamaño de teléfono, contra la base local: alta y stock; entregar, regresar y falta de stock; inventario propio y archivado; y entregas sin S35 instalado, como producción hoy.
- Todas las pruebas `tests/*.mjs` y la simulación de 12 reglas: pasaron.
- **No ejecutadas:** Supabase real, PostgreSQL 17, sesiones reales e iPhone Safari.

### 5. Qué errores o bloqueadores existen
- Ninguno impide la siguiente tarea. Ver "Bloqueadores actuales" para lo que falta antes de producción.
- Al instalar S35, una pantalla de administración abierta con la versión anterior no podrá marcar entregas de Fayuca: mostrará un aviso para recargar.

### 6. Cuál es el siguiente paso exacto
1. Partir de la rama `claude/project-thread-qo09xa`.
2. Agregar en `portal/` la pantalla "Mi Fayuca" con `s35_inventory`, `s35_reserve_central`, `s35_release_central_reservation` y `s35_register_sale`; y en `admin/fayucas-s35.html` los abonos con `s35_register_payment`. Ampliar `tests/s35-admin-ui.cjs`.

**Publicación:** no publicado, no desplegado y no migrado.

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
- GitHub rechazó dos veces la subida de la rama (error 403); el tercer intento funcionó. Resuelto.
- El archivado actual de cortes se bloqueará si el corte tiene unidades acreditadas a una Fayuca.
- No se comparó el código de `main` con la versión activa de las funciones PDF/Excel en Supabase; hacerlo antes de desplegar.
- Solo existe el proyecto Supabase oficial; crear uno de pruebas requiere autorización. El oficial se consultó solo en lectura (estructura, permisos y definiciones), sin leer pedidos ni clientes.

### 6. Cuál es el siguiente paso exacto
1. Partir de la rama `claude/project-thread-qo09xa` en GitHub.
2. Crear `docs/s35/fayucas-admin-draft.sql` con las funciones de alta/activación de Fayucas y captura de stock central, solo para administrador e idempotentes; agregarlo a `tools/build-s35-migration.sh`, a la reversión y a `tests/s35-db/03-pruebas.sql`.

**Publicación:** no publicado, no desplegado y no migrado.

## Registro de la actualización anterior

- Se estableció este archivo como documento canónico de continuidad para Claude.
- Se documentó que S35 está en fase de integración segura y todavía no existe en el esquema productivo.
- Se dejó explícito el siguiente paso: reportes PDF/Excel de prueba y luego migración SQL revisada.

## Historial: contenido reemplazado el 29 de diciembre de 2026

Se conserva como referencia; lo vigente está en las secciones de arriba.

### Bloqueadores al cierre de las 09:35

1. El distribuidor aún no tiene pantalla para ver su Fayuca, apartar stock ni registrar ventas; administración tampoco tiene pantalla para abonos. Las funciones SQL ya existen en los borradores.
2. No existe función para devolver a central piezas no vendidas de un corte ya archivado, ni para conciliar el pago al regresar una entrega de inventario propio.
3. Falta ensayar la migración en un proyecto Supabase de pruebas (producción usa PostgreSQL 17; el ensayo local usó 16). Hoy solo existe el proyecto oficial; crear otro requiere autorización.
4. Ejecutar pruebas de extremo a extremo con admin, dos distribuidores, consignación, propio, pagos, sustituciones, apartado-entrega, muestras y recepciones parciales.
5. Confirmar hosting, dominio, respaldo y rollback antes de producción.

### Siguiente tarea al cierre de las 09:35

Crear en el portal la pantalla "Mi Fayuca" del distribuidor (existencias, apartar y registrar venta) y en administración el registro de abonos, usando las funciones que ya existen y con pruebas locales.

### Bloqueadores al cierre de las 09:15

1. Faltan funciones para dar de alta y activar Fayucas y para capturar el stock central. Sin ellas, la migración deja S35 instalado pero vacío y sin forma de operarlo desde la interfaz.
2. Falta unir "marcar entregado" en admin con la recepción S35 y usar el archivado S35. El archivado actual se bloquea si el corte tiene unidades acreditadas a una Fayuca.
3. Falta ensayar la migración en un proyecto Supabase de pruebas (producción usa PostgreSQL 17; el ensayo local usó 16). Hoy solo existe el proyecto oficial; crear otro requiere autorización.
4. Ejecutar pruebas de extremo a extremo con admin, dos distribuidores, consignación, propio, pagos, sustituciones, apartado-entrega, muestras y recepciones parciales.
5. Confirmar hosting, dominio, respaldo y rollback antes de producción.

### Siguiente tarea al cierre de las 09:15

Preparar en los borradores las funciones de administración para alta/activación de Fayucas y captura de stock central, con pruebas en `tests/s35-db/`. Después, conectar "marcar entregado" con la recepción S35. El ensayo en un Supabase de pruebas espera autorización.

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

## Registro de cierre — 2026-12-29 10:xx (Codex)

1. **Qué se hizo:** se localizó y verificó el Site privado S33 usado anteriormente para las pruebas desde Safari: `https://prive-s33-editorial-valero.selectmeringue8.chatgpt.site`. Se confirmó la ruta de inventario de distribuidor con la cuenta demo: `/inventario/?vista=distribuidor&cuenta=s33-demo-user`.
2. **Qué falta:** probar en el iPhone la interfaz y las operaciones de Fayuca, incluyendo apartados, ventas, abonos, devoluciones y tema claro/oscuro. La actualización del Site con el último commit de la rama queda pendiente de sincronización si la versión visible no contiene los cambios más recientes.
3. **Qué se decidió:** continuar las pruebas mediante el Site S33 de ChatGPT, sin Netlify, sin publicar producción y sin ejecutar migraciones en Supabase.
4. **Pruebas realizadas:** el Site respondió y redirigió al acceso privado de ChatGPT; esto confirma que el enlace existe y está protegido. El navegador de ChatGPT no pudo mostrarlo sin autenticación; Safari debe usar la misma cuenta autorizada.
5. **Errores o bloqueadores:** el Site es privado y requiere sesión de ChatGPT. El intento de exponer localhost por LocalTunnel falló con HTTP 502; no se usó Netlify ni otro túnel.
6. **Siguiente paso exacto:** abrir en Safari: `https://prive-s33-editorial-valero.selectmeringue8.chatgpt.site/inventario/?vista=distribuidor&cuenta=s33-demo-user`. Si la versión visible no incluye lo último de S35, sincronizar el checkout S33 con `claude/project-thread-qo09xa` y volver a publicar únicamente el Site privado.

**Rama local:** `claude/project-thread-qo09xa` · **Producción:** no publicado · **Supabase:** no migrado.

## Registro de validación — 2026-12-29

1. **Qué se hizo:** Ángel probó desde Safari en iPhone la ruta de distribuidor del Site privado S33: `/inventario/?vista=distribuidor&cuenta=s33-demo-user`.
2. **Qué falta:** probar por separado el panel administrativo, los flujos reales con Supabase aislado y las operaciones de abonos/devoluciones cuando estén conectadas a datos reales.
3. **Qué se decidió:** se considera aprobada la revisión visual y funcional de la vista de distribuidor probada en el iPhone. Se mantiene el entorno aislado, sin Netlify, sin producción y sin migración.
4. **Pruebas realizadas:** el usuario informó que probó la vista desde Safari y que todo aparenta funcionar correctamente.
5. **Errores o bloqueadores:** no se reportaron errores durante esta prueba. La validación no sustituye las pruebas de RLS, SQL ni de datos reales.
6. **Siguiente paso exacto:** continuar con la prueba del panel administrativo de Fayucas y registrar cualquier ajuste encontrado antes de considerar el lanzamiento.

**Resultado de Safari iPhone:** aprobado por el usuario · **Publicación de producción:** no realizada.

## Registro de validación administrativa — 2026-12-29

1. **Qué se hizo:** Ángel probó también el panel administrativo de Fayucas en el Site privado S33 desde Safari del iPhone.
2. **Qué falta:** ejecutar pruebas con una base Supabase aislada, validar RLS con distintos roles y conectar/validar los flujos reales de abonos, devoluciones, entregas y reportes antes de producción.
3. **Qué se decidió:** se considera aprobada la revisión manual del panel administrativo en el entorno de pruebas. Se mantiene la decisión de no usar Netlify, no publicar producción y no migrar Supabase.
4. **Pruebas realizadas:** el usuario informó que probó el panel y que todo aparenta funcionar correctamente.
5. **Errores o bloqueadores:** no se reportaron errores en la prueba manual. La aprobación visual no sustituye la validación de seguridad, base de datos y transacciones reales.
6. **Siguiente paso exacto:** revisar el alcance restante de S35 y preparar las pruebas finales antes de autorizar cualquier migración o publicación.

**Resultado de pruebas manuales:** vista de distribuidor y panel administrativo aprobados por el usuario · **Producción:** no publicada.

## Registro de sincronización Site S33 — 2026-12-29

1. **Qué se hizo:** se sincronizó el Site privado S33 con los archivos S35 de la rama `claude/project-thread-qo09xa`: portal/distribuidor actualizado, estilos de Fayucas, panel administrativo `admin/fayucas-s35.html` y este traspaso.
2. **Qué falta:** repetir en Safari la prueba de las pantallas sincronizadas. La validación de RLS, transacciones y cobros reales sigue fuera del Site de pruebas.
3. **Qué se decidió:** usar el Site de ChatGPT como entorno de revisión, sin Netlify, sin publicación de producción y sin migración de Supabase.
4. **Pruebas realizadas:** `node --check dist/portal/portal.js` pasó; el Site se publicó correctamente en privado.
5. **Errores o bloqueadores:** no hubo errores de publicación. El Site sigue siendo un entorno de pantallas/flujo y no prueba la seguridad ni las transacciones reales de Supabase.
6. **Siguiente paso exacto:** abrir nuevamente el enlace S33 desde Safari y comprobar que la versión sincronizada conserva el flujo aprobado.

**Site:** `https://prive-s33-editorial-valero.selectmeringue8.chatgpt.site` · **Commit interno del Site:** `d3747fe9c8fb6a5dde156f53f2ab8399b2cbf138` · **Deploy:** exitoso.
**Rama GitHub separada:** `codex/site-s33-sync-2026-12-29` · **Commit:** `c5ffe11436c4f1fd9f3b6ed6d5d9dcea15152d3d` · **Producción:** no publicada.

## Corrección de recursos del Site — 2026-12-29

1. **Qué se hizo:** se corrigió el Site S33 agregando `dist/IMAGES/` con las 1,094 imágenes usadas por el portal S35.
2. **Qué falta:** repetir la prueba desde Safari y confirmar que las tarjetas de perfumes ya muestran sus imágenes.
3. **Qué se decidió:** mantener el Site S33 como entorno privado de pruebas y conservar producción, Netlify y Supabase sin cambios.
4. **Pruebas realizadas:** `node --check dist/portal/portal.js` pasó; el despliegue privado del Site terminó con estado exitoso.
5. **Errores o bloqueadores:** el error visible era que el portal nuevo resolvía rutas `IMAGES/...` que no estaban dentro de `dist/` del Site. Ya se corrigió en el checkout del Site.
6. **Siguiente paso exacto:** abrir de nuevo `/inventario/?vista=distribuidor&cuenta=s33-demo-user` y comprobar carga de tarjetas e imágenes.

**Nuevo commit interno del Site:** `056f7fc72081a21ec8f2dbbcf3e9ea699071e25f` · **Deploy privado:** exitoso · **Producción:** no publicada.

## Corrección de sincronización y preparación de pruebas S35 — 2026-12-29 10:45

1. **Qué se hizo:** se retomó el último traspaso entregado por Claude como fuente de verdad. Se confirmó que la rama de trabajo es `claude/project-thread-qo09xa` y que S35 contiene Mi Fayuca, abonos, devoluciones, entregas, historial y corrección/anulación de ventas. Se revisó el Site privado existente y se identificó que el intento anterior había mezclado archivos del portal real con la demo local, por lo que ocultaba o eliminaba de la navegación Mi Fayuca, Entregas y Mi cuenta. Se reconstruyó la navegación del portal demo con accesos directos a las pantallas S35 locales, conservando la capa de datos en `localStorage` sin Supabase.
2. **Qué falta:** publicar esta corrección en el Site privado y probar desde Safari/iPhone las rutas de administrador, distribuidor, inventario/apartados, entregas, abonos, historial y anulación con motivo obligatorio. Los PDF/Excel publicados todavía deben actualizarse para separar Fayuca cuando se autorice el lanzamiento.
3. **Qué se decidió:** el código S35 de la rama de Claude es la referencia; el texto `s33` del dominio solo identifica el Site privado antiguo y no debe interpretarse como la versión del código. Se mantienen las reglas acordadas para corrección de ventas: solo administración anula, motivo obligatorio, sin límite de tiempo, la venta original permanece en historial, las piezas regresan a Fayuca, la consignación reduce $250 por pieza y se bloquea si los abonos ya superarían la venta corregida. No se toca producción, `main` ni Supabase.
4. **Qué pruebas se realizaron:** `node --check` pasó en `dist/fayucas/fayucas.js`, `dist/inventario/inventory.js`, `dist/s33-preview-api.js` y `dist/portal/portal.js`; `git diff --check` pasó. Se verificó que `dist/fayucas/fayucas.js` ya contiene el flujo demo de ventas, abonos, entregas, historial y `voidSale`, y que los archivos demo cargan con datos locales.
5. **Qué errores o bloqueadores existen:** el despliegue privado no aceptó el commit nuevo porque el repositorio remoto configurado por el Site sigue apuntando a `main` en `056f7fc...`. No se hizo `push` a `main` porque eso modificaría la rama que el proyecto reserva para producción. Por tanto, el Site visible todavía conserva el deploy anterior hasta autorizar una sincronización segura del repositorio del Site o configurar el Site para consumir una rama separada.
6. **Siguiente paso exacto:** decidir si se autoriza publicar el código del Site privado en su repositorio configurado aunque esté en `main`, dejando claro que sería solo el contenido del Site de pruebas y no un deploy de producción; si no se autoriza, cambiar la configuración del Site a `codex/site-s33-sync-2026-12-29` y después desplegar. Cuando el Site esté actualizado, abrir desde iPhone: `/fayucas/?vista=admin`, `/fayucas/?vista=distribuidor&cuenta=s33-demo-user` y `/inventario/?vista=distribuidor&cuenta=s33-demo-user`.

**Estado actual:** S35 como fuente de verdad · Site privado pendiente de publicar esta corrección · producción no publicada · Supabase no migrado · Netlify no usado.

## Site privado S35 nuevo publicado — 2026-12-29 10:55

1. **Qué se hizo:** como el Site anterior estaba fijado a `main`, se creó un Site privado independiente para S35 y se cargó la demo local actualizada. El nuevo Site conserva Mi Fayuca, inventario/apartados, entregas, abonos, historial, tema claro/oscuro y anulación/corrección de ventas con datos locales. Se mantuvo la navegación explícita para que no desaparezcan Mi Fayuca, Entregas ni Mi cuenta.
2. **Qué falta:** Ángel debe abrir el nuevo enlace desde Safari en su iPhone con la misma cuenta autorizada de ChatGPT y comprobar las rutas principales. Después debe reportar cualquier ajuste visual o funcional. Los PDF/Excel de producción todavía deben separar Fayuca antes del lanzamiento oficial.
3. **Qué se decidió:** este nuevo Site es el entorno oficial de pruebas S35. El Site antiguo `prive-s33-editorial-valero` queda sin tocar. No se usa Netlify, no se publica producción, no se modifica `main` del repositorio del catálogo y no se migra Supabase.
4. **Qué pruebas se realizaron:** el flujo oficial de Sites preparó y subió el repositorio del Site; la publicación terminó con `status: succeeded`. Pasaron los `node --check` de `dist/fayucas/fayucas.js`, `dist/inventario/inventory.js`, `dist/s33-preview-api.js` y `dist/portal/portal.js`, además de `git diff --check`. El navegador remoto llegó al acceso de ChatGPT, pero no pudo entrar al Site porque requiere la sesión autorizada; Safari del usuario debe hacer la prueba final.
5. **Qué errores o bloqueadores existen:** el navegador de prueba no tiene la sesión del propietario, por lo que no se pudo validar visualmente después del login desde aquí. Esto no indica un error del Site. La validación pendiente es manual en iPhone. La seguridad/RLS y las transacciones reales de Supabase siguen pendientes de pruebas aisladas.
6. **Siguiente paso exacto:** abrir en Safari: `https://prive-s35-pruebas-privadas.selectmeringue8.chatgpt.site`. Probar directamente: `/fayucas/?vista=admin`, `/fayucas/?vista=distribuidor&cuenta=s33-demo-user` y `/inventario/?vista=distribuidor&cuenta=s33-demo-user`. Revisar: Mi Fayuca, registrar venta, historial, anulación con motivo, abonos, entregas, apartados, Mi cuenta y modo oscuro.

**Site S35:** `https://prive-s35-pruebas-privadas.selectmeringue8.chatgpt.site` · **Proyecto:** `appgprj_6b33e4c456f88191a8ee25dba6184031` · **Commit del Site:** `2ebb4c67f2fc535a5df3aefc69ccb74a46f350b5` · **Deploy:** exitoso (`appgdep_6b33e5aa3ca48191ad03ee3f5c637fde`) · **Producción:** no publicada.

## Validación final de Ángel en el Site S35 — 2026-12-29

1. **Qué se hizo:** Ángel abrió y probó el nuevo Site privado S35 desde Safari/iPhone después de su publicación.
2. **Qué falta:** sincronizar el catálogo de demostración si se desea que muestre perfumes agregados después de crear el Site. Antes de producción también faltan actualizar PDF/Excel para separar Fayuca y ejecutar la validación real de Supabase/RLS.
3. **Qué se decidió:** Ángel confirmó que la versión S35 nueva está bien y queda aprobada para continuar. El catálogo que no muestra altas recientes es solo una copia demo estática; no es un error de la interfaz ni del código. Producción, `main`, Supabase y Netlify siguen sin cambios.
4. **Qué pruebas se realizaron:** prueba manual aprobada por Ángel en iPhone/Safari sobre el Site S35 nuevo, incluyendo las pantallas y navegación entregadas para la revisión.
5. **Qué errores o bloqueadores existen:** ninguno reportado en la prueba manual. La demo no refleja automáticamente altas nuevas de Supabase porque no está conectada en vivo.
6. **Siguiente paso exacto:** continuar desde S35 con la sincronización del catálogo demo solo cuando sea necesaria, después actualizar reportes PDF/Excel y preparar la revisión final previa a producción.

**Confirmación del usuario:** “Al parecer todo bien” · **Site S35 aprobado manualmente en iPhone:** sí.

## Protocolo permanente de coordinación Codex ↔ Claude — obligatorio

Este archivo es la fuente de continuidad del proyecto PRIVÉ. Codex y Claude deben leerlo completo antes de modificar código, reportes, migraciones, Sites o ramas.

### Reglas para ambos agentes

1. **Fuente de verdad:** el código de trabajo actual es la rama `claude/project-thread-qo09xa`, salvo que este archivo indique explícitamente otra rama, commit o Site. No usar S33 como fuente de código; `s33` solo aparece en el dominio antiguo del Site y en datos demo heredados.
2. **Estado real frente a demo:** distinguir siempre entre código S35, datos demo estáticos, Site privado de pruebas y producción/Supabase. Que un perfume nuevo no aparezca en la demo no significa que el código esté desactualizado.
3. **Antes de modificar:** leer este archivo completo, comprobar la rama y el commit actual, revisar el estado del repositorio y confirmar si el cambio es local, para el Site demo o para producción.
4. **Después de cada tarea:** antes de responder, actualizar este mismo archivo con los seis apartados obligatorios: qué se hizo, qué falta, qué se decidió, qué pruebas pasaron, errores/bloqueadores y siguiente paso exacto. Incluir fecha/hora, rama, commit, archivos relevantes y URLs.
5. **Sincronización obligatoria:** actualizar la copia del archivo en la rama donde se trabajó y, cuando sea posible, la copia de Library. Si no se puede hacer `push`, no decir que quedó sincronizado: registrar el error exacto y el commit local. El siguiente agente debe corregir la sincronización antes de continuar.
6. **No confiar en copias adjuntas viejas:** si el archivo recibido por el usuario no contiene los últimos registros, comparar contra la rama/Library y usar la versión más reciente por commit y fecha. No borrar registros anteriores importantes; agregar un registro correctivo.
7. **Sites:** el Site vigente de pruebas S35 es `https://prive-s35-pruebas-privadas.selectmeringue8.chatgpt.site`. El Site `prive-s33-editorial-valero` es legado. Registrar siempre el `project_id`, commit del Site, deployment y si la publicación fue exitosa.
8. **Producción:** no publicar, migrar Supabase, modificar `main`, cambiar hosting ni actualizar PDF/Excel de producción sin autorización explícita de Ángel. Las pruebas del Site usan datos locales y no validan RLS ni transacciones reales.
9. **Decisiones del usuario:** no volver a preguntar decisiones ya registradas. Para la corrección de ventas quedan vigentes las reglas documentadas: solo administración anula, motivo obligatorio, sin límite de tiempo, la venta original permanece en historial, las piezas regresan a Fayuca, la consignación reduce $250 por pieza y se bloquea si los abonos superarían la venta corregida.
10. **Entrega al usuario:** al cerrar una tarea, entregar el enlace del traspaso actualizado y mencionar claramente el commit/URL que debe usar el otro agente. Si el usuario confirma una prueba, registrarla literalmente como aprobación y no dejarla como pendiente.

### Instrucción de cierre para Claude

Claude: antes de trabajar, lee todo este archivo y confirma la rama/commit que estás usando. Al terminar cualquier tarea, actualiza este mismo `PRIVE_TRASPASO_ACTUAL_CLAUDE.md` en la rama de trabajo con el protocolo de seis apartados, realiza commit y deja el hash. Si el `push` o la actualización de Library falla, informa el fallo y no presentes el trabajo como sincronizado. Antes de pedirle a Ángel otra prueba, verifica que el Site y la URL indicados en el último registro correspondan a la versión que estás solicitando probar.

### Instrucción de cierre para Codex

Codex: aplica exactamente el mismo protocolo. Si Claude dejó avances en `claude/project-thread-qo09xa`, parte de ese estado y no de una copia anterior del Site. Después de cada tarea sincroniza este archivo en la rama de Claude y Library cuando las herramientas lo permitan, registra commits y deployments, y comunica cualquier divergencia antes de continuar.
