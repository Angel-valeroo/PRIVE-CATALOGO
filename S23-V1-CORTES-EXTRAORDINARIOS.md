# PRIVÉ S23 V1 · Cortes extraordinarios

## Objetivo
Permitir al Administrador crear un corte excepcional sin mover ni alterar los cortes regulares. El corte extraordinario cierra en la fecha/hora elegida y, al terminar, el portal continúa automáticamente con el siguiente corte regular.

## Flujo
1. Admin > Cortes > **+ Corte extraordinario**.
2. Elegir fecha de pedido/surtido, fecha y hora de cierre, y motivo opcional.
3. Mientras sea el corte abierto más próximo, el portal lo muestra como **EXTRAORDINARIO**.
4. Si existe motivo, el distribuidor lo ve en su pedido.
5. Cada distribuidor puede confirmar un pedido en el extraordinario y, después de que cierre, hacer otro pedido normal para el viernes.
6. Los reportes PDF/Excel se generan igual que siempre, seleccionando ese corte.

## Integración
Los pedidos extraordinarios usan las mismas tablas `orders` y `order_items`, con un `cycle_id` normal. Por ello cuentan automáticamente en:
- Top más vendidos mensual.
- Historial.
- PDF/Excel proveedor e individuales.
- Pendientes de entrega.
- Totales y reportes administrativos.

## Archivos frontend
- `admin/index.html`
- `admin/admin.js`
- `admin/admin.css`
- `portal/portal.js`
- `portal/index.html` (solo cache-busting de JS)

## Base de datos
Ejecutar `sql/PRIVE-S23-V1-CORTES-EXTRAORDINARIOS.sql` antes de publicar el frontend.

No modifica las cuatro Edge Functions de S22.
