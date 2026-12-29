# PRIVÉ S35 · Validación y puerta de lanzamiento

**Estado:** desarrollo aislado, NO publicar ni ejecutar en producción. Rama: `claude/project-thread-qo09xa`.

## Actualización 2026-12-29: reportes y migración ensayada (prevalece sobre notas anteriores)
- PDF y Excel individuales ya clasifican por destino en esta rama; ver `REPORTS-CONTRACT.md`. No desplegados.
- `PRIVE-S35-MIGRACION-REVISADA.sql` reúne los borradores en una transacción; `PRIVE-S35-ROLLBACK.sql` la revierte y se niega si ya hay registros. Ninguno se ejecutó en Supabase.
- `bash tests/s35-migration-local.sh` ensaya ambos en un PostgreSQL 16 local desechable (producción usa 17), con roles, RLS y las funciones actuales de pedidos y entregas.
- Defectos corregidos en los borradores: una recepción revertida impedía volver a recibir; el dueño no podía leer sus reversiones; en un pedido reabierto se podía cambiar el destino, el aroma o bajar la cantidad de unidades ya recibidas.
- Alta/activación de Fayucas, captura de stock central, entregas y archivado S35 ya están conectados en admin. `S35_UI=1 bash tests/s35-migration-local.sh` prueba también esas pantallas en Chromium.
- Recepción y reversión son funciones internas: toda entrega de Fayuca pasa por `s35_admin_set_delivery_units`.
- Pantalla del distribuidor "Mi Fayuca", abonos y devolución de piezas no vendidas: hechas y probadas en local.
- Revisión de los seis commits de `codex/s35-local`: su contenido está integrado y sus casos cubiertos en `tests/s35-db/03-pruebas.sql`.
- Propuesta de Codex, no implementada: al eliminar una partida con historial de recepciones, mostrar «No puedes eliminar esta partida porque tiene un historial de recepciones en Fayuca. Solicita revisión al administrador; el historial debe conservarse.»
- Hecho y probado en local: anular una venta errónea (`s35_admin_cancel_sale`) y enlace "Fayucas" en el menú. Falta: conciliar devoluciones de inventario propio.
- `tests/s35-supabase-local.cjs`: ensayo completo en PostgreSQL 17 de Supabase, GoTrue, PostgREST y Edge Functions locales, incluida recepción y reversión simultáneas. Sin proyecto en la nube, por decisión de Angel. Comparación de `PRIVE-SISTEMA` hecha el 2026-12-29 en solo lectura; resultado en el traspaso. Orden de salida: migración, Edge Functions individuales, páginas.

## Pruebas internas en ChatGPT (sin Netlify)
- Las revisiones visuales e interacciones de prototipo se realizan dentro de ChatGPT; no utilizamos Netlify como entorno de pruebas.
- `docs/s35/business-rules-simulation.test.cjs`: 12 escenarios deterministas ejecutados en un entorno JavaScript aislado y aprobados: apartados, entrega parcial, idempotencia, deudas, abonos, compra propia, resurtidos y muestras.
- `docs/s35/fayucas-samples-guard-draft.sql`: borrador de validación SQL de máximo una muestra dependiente por línea etiquetada Fayuca; no altera pedidos regulares.
- **Límite de evidencia:** los escenarios son una simulación de las reglas y NO ejecutan procedimientos PostgreSQL; no acreditan integridad, seguridad, permisos, compatibilidad con entregas reales ni experiencia Safari.

## Detalle de pedidos confirmados y contrato de exportación
- Portal `portal/portal.js`: historial confirmado indica "Pedido habitual", "Fayuca · Resurtido" o "Fayuca · Stock extra" por `order_item_id` para distribuidores habilitados.
- Administración `admin/admin.js`: detalle de pedidos muestra el destino por partida en la nota operativa; si S35 no existe, no afecta el detalle tradicional.
- **Pruebas estáticas:** ambos archivos JavaScript pasaron validación de sintaxis. No se ejecutaron pruebas reales con sesiones o datos.
- `docs/s35/REPORTS-CONTRACT.md`: define contrato de PDF/Excel para pedidos mixtos; no se han editado ni publicado las funciones actuales de generación.
- Requisito: verificar que los informes de proveedor y los cortes conserven cantidades y claves privadas sin exposición previa a la confirmación.

## Formulario Agregar/Editar perfume integrado a S35
- `portal/index.html`: selector de destino en el formulario del perfume, disponible únicamente con Fayuca habilitada.
- `portal/portal.js`: al agregar o editar conserva el flujo legacy para pedidos habituales y usuarios sin Fayuca. Para partidas de Fayuca llama RPC S35 atómica.
- `docs/s35/fayucas-order-atomic-draft.sql`: dos funciones que envuelven las RPC legacy de agregar/editar y clasifican la partida en **una misma transacción SQL**; no dejan partidas a medio etiquetar si falla un paso.
- `portal/s35-fayucas.css`: controles adecuados para móvil, tema claro y oscuro.
- Se verificó sintaxis JavaScript y coincidencia estática de referencias entre HTML/JS/SQL; falta navegador real y ejecución SQL en base aislada.
- **Advertencia:** la UI aún no muestra la selección de destino en documentos PDF/Excel de pedidos confirmados; tampoco sustituye validaciones del servidor sobre muestras y reportes.
- La consulta del panel y los pedidos actuales no se han modificado en producción.

## Integración real del carrito (rama S35)
- `portal/portal.js` incorpora selección de destino por partida: pedido habitual, Fayuca resurtido, Fayuca stock extra. Mantiene un solo pedido y usa la RPC `s35_set_order_destination`.
- Los selectores solo aparecen a distribuidores con Fayuca activa y cuando las consultas del backend S35 funcionan. Sin migración, conserva el flujo normal sin generar datos ficticios.
- Las selecciones se cargan mediante `s35_my_order_destinations` cada vez que se refresca el pedido y permanecen identificadas por `order_item_id`.
- Se previene intentar asignar partidas con más de una muestra a Fayuca; las reglas definitivas siguen siendo responsabilidad del backend.
- `portal/s35-fayucas.css` y `portal/index.html` dan estilo móvil y adaptable al tema del selector.
- **Verificado:** sintaxis JS del archivo del portal mediante parser, presencia de carga protegida y guardas; falta ejecución funcional real en navegador y base de pruebas.
- Pendiente: seleccionar destino desde el formulario al agregar un perfume, integración de reportes posteriores a la confirmación y validación de edición simultánea. No desplegar todavía.

## Pedidos mixtos y muestras (nueva etapa)
- `docs/s35/fayucas-order-destinations-draft.sql`: función para marcar cada partida como `regular`, `fayuca_restock` o `fayuca_extra` sin generar otro pedido; exige titular/administrador, pedido editable y Fayuca habilitada.
- La consulta `s35_my_order_destinations` devuelve la clasificación sin incluir claves privadas de perfume.
- `docs/s35/fayucas-sample-guard-draft.sql`: protege las muestras dependientes de renglones marcados para Fayuca; máximo una muestra por partida y no se altera una partida confirmada.
- El etiquetado todavía NO está integrado al carrito del portal, a la confirmación ni a los reportes de cortes. Las funciones SQL son borradores, no están instaladas.
- Estas reglas requieren pruebas con funciones legacy `portal_update_order_item`, `portal_delete_order_item`, `confirm_order` y movimientos administrativos. Reabrir un pedido puede requerir validaciones adicionales.
- Las pruebas de interfaz se harán **dentro de ChatGPT** (sin Netlify), y las pruebas reales de SQL requerirán una base aislada. No confundir simulaciones de ChatGPT con transacciones reales.

## Panel real de lectura (rama aislada)
- `admin/fayucas-s35.html` conserva estilo S35 V6, tema claro/oscuro, filtros y KPIs.
- Consulta datos del proyecto Supabase con sesión de admin activa; rechaza una sesión no admin.
- **No hay datos de demostración**, operaciones de escritura ni enlace en navegación principal.
- Si las tablas S35 no existen, muestra error de indisponibilidad; no inventa existencias.
- KPIs resumidos en navegador a partir de tablas RLS: el conteo semanal usa últimos siete días, no inicio de semana comercial; revisar definición antes del lanzamiento.
- Requiere probar RLS, paginación y rendimiento para conjuntos grandes, así como cuentas con perfiles de distribuidores; aún no se ha verificado en navegador real.

## Archivos incorporados
- `docs/s35/fayucas-schema-draft.sql`: tablas nuevas, relaciones, restricciones, lectura bajo RLS y sin escrituras directas desde clientes.
- `docs/s35/fayucas-rpc-draft.sql`: ventas y abonos con `auth.uid()`, comprobación de rol, bloqueo transaccional e idempotencia.
- `docs/s35/fayucas-delivery-draft.sql`: recepción por lote parcial del perfume de un pedido etiquetado para Fayuca. Mantiene clave logística tras el archivado, sin contabilizar muestras.

- `docs/s35/fayucas-transfers-draft.sql`: transferencia central a Fayuca, liquidación propia (declarada por administrador) y primera caja mínima de 30 unidades.
- `docs/s35/fayucas-reservations-draft.sql`: apartado central y liberación, con operaciones repetidas controladas.

## Decisiones de aislamiento
1. Ningún dato del HTML S35 V6 se importa, migra o interpreta como ventas reales.
2. Se usan exclusivamente tablas con prefijo `s35_` para preparar el módulo, sin alterar el esquema de pedidos actual.
3. Las nuevas tablas no permiten INSERT, UPDATE ni DELETE directos al navegador.
4. Sin conexión a entregas reales, el panel debe permanecer deshabilitado y jamás mostrar cifras demo como reales.
5. Los borradores aún no se han ejecutado en una base de pruebas, ni tienen pruebas end-to-end. La función de recepción solo cubre partidas etiquetadas; falta enganchar automáticamente el evento de entrega y verificar compatibilidad con la lógica de archivo/cancelación.
6. La primera caja de inventario propio (mínimo 30 a $200, pagada por completo), sus traspasos desde almacén y la recepción parcial todavía requieren transacciones específicas.
7. Es necesario enlazar el pedido mixto a `order_items` sin duplicar ni reescribir pedidos existentes.

## Reversión y archivado de S35: borradores añadidos
- `docs/s35/fayucas-reversal-draft.sql`: reversión completa, exclusiva de administración, con motivo, registro compensatorio e idempotencia; bloquea si faltan unidades disponibles en Fayuca y no permite tratar un corte ya archivado como reversión logística.
- `docs/s35/fayucas-archive-draft.sql`: nuevo archivado que valida que no haya pendientes, marca `delivery_cycles.archived_at` antes de borrar el seguimiento logístico en la misma transacción, y conserva `s35_receipts`.
- El guard de `delivery_items` calcula únicamente recibos netos no revertidos y permite la limpieza cuando el corte ya está archivado. Las funciones antiguas de archivado **no se han modificado**: pueden quedar bloqueadas con S35; la interfaz necesitará usar el nuevo flujo.
- Las recepciones S35 guardan el identificador del apartado usado. Al revertir, se devuelve el físico a central y se restaura el apartado pendiente en una única transacción.
- El borrador de reversión no prueba qué unidades concretas se vendieron cuando existen varios ingresos del mismo aroma; hay que validar y decidir la política de trazabilidad antes de habilitarlo.

## Protección de reversiones logísticas (nueva)
- `docs/s35/fayucas-delivery-guard-draft.sql` introduce una protección de base de datos que **rechaza** borrar, reducir o cambiar la identidad de una entrega ya acreditada a Fayuca.
- Es una protección **fail-closed** para el archivado antiguo. El nuevo archivado S35 tiene una excepción controlada mediante el estado del corte en la misma transacción. Ninguno de ambos está instalado.
- La reversión de recepción ya está modelada, pero requiere pruebas funcionales y verificación de trazabilidad cuando existen ventas posteriores.
- Este trigger no sustituye la integración automática entre el botón de entrega y el asiento S35.

## Avance del traslado atómico (borrador, sin ejecutar)
- `fayucas-delivery-draft.sql`: operación de **consignación** debita físico central, descuenta el apartado vinculado cuando corresponda, registra recibo y acredita stock de Fayuca en la misma transacción. Una entrega parcial mantiene el resto del apartado.
- Inventario propio mediante pedido **bloqueado explícitamente** hasta implementar y conciliar el cobro, evitando transferencias involuntariamente gratuitas.
- La validación exige un pedido confirmado, partida etiquetada para esa Fayuca, entrega logística de perfume, usuario dueño coincidente y control de cantidad por clave logística.
- **No probado:** falta enlazar directamente esta operación con el flujo de marcar entregado; no se debe usar el método anterior en paralelo. Falta compatibilidad con desmarcado de entrega, cancelación, reapertura y archivado del corte.

## Bloqueadores detectados en la revisión
- Ya existe un **borrador de traslado atómico para consignación**, pero falta ejecutarlo en clon y conectarlo al evento de entrega real con pruebas de reversión. No usarlo en producción.
- El módulo logístico oficial permite revertir entregas y borrar registros al archivar cortes; debemos evitar que ello deshaga sin reconciliación un inventario ya recibido.
- El pago de inventario propio se acredita por referencia administrativa; falta conciliación de pagos y verificación externa.
- Las existencias centrales reales aún requieren captura/conciliación inicial. Nunca importarlas desde el HTML de demostración.
- No hay pruebas SQL ejecutadas ni pruebas en Safari iPhone, portal y administrador.

## Pruebas obligatorias antes de activar producción
- [ ] Migración ensayada en clon aislado con respaldo restaurable.
- [ ] Revisar políticas RLS como administrador, distribuidor A, distribuidor B y sesión anónima.
- [ ] Vendedor A no puede ver ni modificar Fayuca B.
- [ ] Distribuidor sin Fayuca puede consultar stock central pero no apartarlo.
- [ ] El stock central distingue físico, reservado y disponible.
- [ ] Recibir parcialmente y repetir la misma confirmación no duplica unidades (lógica propuesta, no ejecutada).
- [ ] Probar reversa administrativa de recepción con historial compensatorio, apartado restaurado y agotamiento tras ventas.
- [ ] Validar recepción y archivado con nuevos métodos S35 y asegurar que funciones antiguas no corran en paralelo; probar cancelación y reapertura.
- [ ] Apartar, entregar, liberar o cancelar sin existencias negativas.
- [ ] Pedido normal y resurtido/extra se confirman juntos, con origen por partida.
- [ ] Etiquetar una línea ajena debe fallar; etiqueta confirmada no cambia sin reapertura.
- [ ] Selección del destino en carrito: distribuidor autorizado, cuenta sin Fayuca, admin y sesión expirada; validar no alterar pedidos previos.
- [ ] Crear nueva partida Fayuca y actualizarla con RPC atómica, reintento, error forzado y rollback completo.
- [ ] Comprobar cambio de destino desde editor y carrito, cierre/reapertura, sin pérdidas de muestras ni claves anticipadas.
- [ ] Editar línea Fayuca a más de una muestra debe fallar incluso por RPC legacy.
- [ ] No se puede pedir muestra sola ni más de una por perfume solicitado; elimina la muestra al eliminar el padre.
- [ ] Las muestras no cuentan para inventario, deuda ni meta de 15.
- [ ] Venta de consignación resta stock físico y suma $250 por unidad al adeudo.
- [ ] Registrar dos veces la misma venta con el mismo ID no duplica deuda ni descuenta dos veces.
- [ ] Un abono parcial reduce saldo, repetido con mismo ID no duplica el cobro, nunca permite saldo negativo.
- [ ] Inventario propio: primera caja mínimo 30 piezas liquidadas a $200 c/u; resurtido posterior $200 sin mínimo y venta sin deuda.
- [ ] Permisos de alta/baja, sustituciones, stock extra y resurtidos.
- [ ] Corte lunes/viernes, reportes y claves privadas no sufren regresiones.
- [ ] Etiquetas de pedido confirmado coinciden entre historial de distribuidor, detalle administrativo y los futuros PDF/Excel.
- [ ] Implementación posterior de PDF/Excel con separación visual de destino, sin multiplicar cantidad ni afectar reportes históricos.
- [ ] Panel móvil iPhone Safari, tema oscuro/claro, navegación y accesibilidad.
- [ ] Comprobar el nuevo panel de lectura con cuenta admin, distribuidor y sesión expirada; validar datos, RLS, totales y estados de error.
- [ ] Verificar hosting real de `www.perfumeriaprive.com`, deploy de prueba distinto del oficial, y rollback.
- 2026-12-29: hosting confirmado (GitHub Pages desde `main`). Orden, comprobaciones y reversión: `PLAN-LANZAMIENTO.md`.

**No confundir:** agregar borradores de SQL a una rama NO equivale a probar el sistema ni a lanzarlo.

## Publicación del diseño aprobado (29 de diciembre de 2026)

- [x] Pantallas reales `/fayucas/` e `/inventario/`, con «Enviar stock a una Fayuca».
- [x] Modo día/noche en catálogo, portal, administración y Entregas.
- [x] Pruebas locales completas (detalle en el traspaso, registro de las 12:55).
- [ ] Publicación por Codex: solo archivos del sitio, sin migración.
- [ ] Revisión en el iPhone de Angel.
