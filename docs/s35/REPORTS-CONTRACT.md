# PRIVÉ S35 · contrato de reportes y cortes (diseño aislado)

## Alcance ya integrado en rama
- **Distribuidor:** historial de pedidos confirmados indica destino por partida, obtenido de `s35_my_order_destinations` y unido por `order_item_id`.
- **Administrador:** detalle de pedido confirmado incluye el mismo destino por partida dentro de la celda de notas.
- **Pedido habitual:** las partidas sin registro en `s35_order_lines` aparecen como "Pedido habitual".
- Si el módulo S35 no está disponible, los detalles existentes siguen funcionando y no se muestran etiquetas inventadas.
- No se creó un pedido nuevo, no se alteró el folio ni se tocaron los endpoints de PDF/Excel.

## Contrato que debe cumplir la exportación definitiva
1. La fuente de verdad es `orders` + `order_items`, con `s35_order_lines` opcional. No multiplicar cantidades con un JOIN sin llave única.
2. **Una sola orden y folio**, con secciones: habitual, Fayuca resurtido, Fayuca stock extra. Mantener todas las cantidades originales.
3. En cada línea conservar `order_item_id`, perfume, presentación, cantidad, `sample_quantity`, distribuidor, y destino. Separar muestras de perfumes al contabilizar existencias y deuda.
4. Mostrar claves privadas únicamente en documentos y vistas permitidos **después** de confirmar el pedido. Nunca anticiparlas en vista previa del carrito.
5. PDF y Excel de proveedor deben conservar agrupación de partidas por distribuidor y cortes existentes, sin cambiar reglas previas de prioridad.
6. Al archivar o reabrir cortes, conservar etiquetas y su relación con los movimientos sin volver a incrementar inventario.
7. Para Fayuca de inventario propio, impedir ingreso físico sin liquidación verificada; no confundir transferencia administrativa con venta de consignación.
8. Error/falta de tablas S35 no debe producir PDF marcado como final si el pedido contiene partidas Fayuca y no se puede identificar su destino; **fallar de forma explícita**.
9. Validar con una orden mixta de 3 renglones y una muestra asociada: total 3 destinos, un folio, misma suma de unidades antes/después de exportación.

## Pendiente
- Implementar en funciones Edge de generación de PDF/Excel con copia de pruebas y sin cambiar versiones productivas.
- Ensayar consultas y RLS en instancia aislada; verificar exportes reales con fechas de corte, restauración y cancelación.
- Validar Safari iPhone y que el distribuidor no pueda leer pedidos de otra cuenta.
