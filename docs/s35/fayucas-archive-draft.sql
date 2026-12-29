-- S35: archivado compatible con historial de inventario y guardas logísticas.
-- Solo habilitar en staging una vez ensayada la reversión.
-- No elimina recibos S35; el cambio de archivado y limpieza es transaccional.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_admin_archive_delivery_cycle(p_cycle_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.assert_active_admin();
 IF p_cycle_id IS NULL THEN RAISE EXCEPTION 'Corte no seleccionado'; END IF;
 PERFORM 1 FROM public.delivery_cycles dc
 WHERE dc.cycle_id=p_cycle_id AND dc.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'El corte de entregas no está activo'; END IF;

 -- Igualdad operacional con admin_archive_delivery_cycle_v28:
 -- nunca archivar mientras existan partidas pendientes.
 IF EXISTS(
   SELECT 1 FROM public.admin_delivery_status_v28(p_cycle_id) s
   WHERE NOT s.delivered
 ) THEN
  RAISE EXCEPTION 'Todavía hay perfumes o muestras pendientes';
 END IF;

 -- Marcar archivado ANTES de limpiar seguimiento, en la misma transacción.
 -- El trigger s35_guard_delivery_change autoriza esa limpieza solo para ciclo archivado.
 UPDATE public.delivery_cycles dc
 SET archived_at=now(),archived_by=auth.uid()
 WHERE dc.cycle_id=p_cycle_id;

 DELETE FROM public.delivery_items di
 USING public.order_items oi,public.orders o
 WHERE di.order_item_id=oi.id AND oi.order_id=o.id AND o.cycle_id=p_cycle_id;
END $$;

REVOKE ALL ON FUNCTION public.s35_admin_archive_delivery_cycle(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_archive_delivery_cycle(uuid) TO authenticated;
COMMIT;
