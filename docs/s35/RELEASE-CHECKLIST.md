# PRIVÉ S35 · Validación y puerta de lanzamiento

**Estado:** desarrollo aislado, NO publicar ni ejecutar en producción. Rama: `s35-fayucas-integracion-segura`.

## Archivos incorporados
- `docs/s35/fayucas-schema-draft.sql`: tablas nuevas, relaciones, restricciones, lectura bajo RLS y sin escrituras directas desde clientes.
- `docs/s35/fayucas-rpc-draft.sql`: ventas y abonos con `auth.uid()`, comprobación de rol, bloqueo transaccional e idempotencia.

## Decisiones de aislamiento
1. Ningún dato del HTML S35 V6 se importa, migra o interpreta como ventas reales.
2. Se usan exclusivamente tablas con prefijo `s35_` para preparar el módulo, sin alterar el esquema de pedidos actual.
3. Las nuevas tablas no permiten INSERT, UPDATE ni DELETE directos al navegador.
4. Sin conexión a entregas reales, el panel debe permanecer deshabilitado y jamás mostrar cifras demo como reales.
5. La primera caja de inventario propio (mínimo 30 a $200, pagada por completo), sus traspasos desde almacén y la recepción parcial todavía requieren transacciones específicas.
6. Es necesario enlazar el pedido mixto a `order_items` sin duplicar ni reescribir pedidos existentes.

## Pruebas obligatorias antes de activar producción
- [ ] Migración ensayada en clon aislado con respaldo restaurable.
- [ ] Revisar políticas RLS como administrador, distribuidor A, distribuidor B y sesión anónima.
- [ ] Vendedor A no puede ver ni modificar Fayuca B.
- [ ] Distribuidor sin Fayuca puede consultar stock central pero no apartarlo.
- [ ] El stock central distingue físico, reservado y disponible.
- [ ] Recibir parcialmente y repetir la misma confirmación no duplica unidades.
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
