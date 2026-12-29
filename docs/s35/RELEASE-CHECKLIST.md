# PRIVÉ S35 · Validación y puerta de lanzamiento

**Estado:** desarrollo aislado, NO publicar ni ejecutar en producción. Rama: `s35-fayucas-integracion-segura`.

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

## Protección de reversiones logísticas (nueva)
- `docs/s35/fayucas-delivery-guard-draft.sql` introduce una protección de base de datos que **rechaza** borrar, reducir o cambiar la identidad de una entrega ya acreditada a Fayuca.
- Es una protección **fail-closed**: también bloqueará el archivado normal del corte mientras esas unidades figuren recibidas. Por ello NO se instala todavía.
- La tarea siguiente es diseñar y probar la reversión de recepción con saldo físico disponible, compensación en el libro de movimientos y vínculo con ventas previas; el archivado debe conservar el libro sin destruir su respaldo.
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
- [ ] Implementar reversa administrativa de recepción con historial compensatorio y prueba de agotamiento tras ventas.
- [ ] Validar la recepción contra entregas archivadas, canceladas y reaperturas, sin bloquear el archivo del corte.
- [ ] Apartar, entregar, liberar o cancelar sin existencias negativas.
- [ ] Pedido normal y resurtido/extra se confirman juntos, con origen por partida.
- [ ] No se puede pedir muestra sola ni más de una por perfume solicitado; elimina la muestra al eliminar el padre.
- [ ] Las muestras no cuentan para inventario, deuda ni meta de 15.
- [ ] Venta de consignación resta stock físico y suma $250 por unidad al adeudo.
- [ ] Registrar dos veces la misma venta con el mismo ID no duplica deuda ni descuenta dos veces.
- [ ] Un abono parcial reduce saldo, repetido con mismo ID no duplica el cobro, nunca permite saldo negativo.
- [ ] Inventario propio: primera caja mínimo 30 piezas liquidadas a $200 c/u; resurtido posterior $200 sin mínimo y venta sin deuda.
- [ ] Permisos de alta/baja, sustituciones, stock extra y resurtidos.
- [ ] Corte lunes/viernes, reportes y claves privadas no sufren regresiones.
- [ ] Panel móvil iPhone Safari, tema oscuro/claro, navegación y accesibilidad.
- [ ] Verificar hosting real de `www.perfumeriaprive.com`, deploy de prueba distinto del oficial, y rollback.

**No confundir:** agregar borradores de SQL a una rama NO equivale a probar el sistema ni a lanzarlo.
