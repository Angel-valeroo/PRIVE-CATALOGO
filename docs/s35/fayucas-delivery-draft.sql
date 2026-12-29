-- PRIVÉ S35 · recepción real de entrega con traslado ATÓMICO del stock central.
-- BORRADOR: NO ejecutar en producción hasta integrar eventos de logística y rollback.
-- INTERNA: solo la llama s35_admin_set_delivery_units, que marca la entrega en la misma transacción.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_receive_order_delivery(
 p_fayuca_id uuid, p_delivery_item_id uuid, p_quantity integer,
 p_request_id uuid, p_reservation_id uuid DEFAULT NULL, p_paid_reference text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=auth.uid();
 v_receipt uuid;
 v_owner uuid; v_mode text; v_enabled boolean;
 v_order_item uuid; v_order_owner uuid; v_perfume uuid;
 v_delivery_key text; v_units integer; v_dest text; v_line_fayuca uuid;
 v_already integer;
 v_stock public.s35_inventory%ROWTYPE;
 v_res public.s35_reservations%ROWTYPE;
BEGIN
 PERFORM public.assert_active_admin();
 IF p_request_id IS NULL OR p_delivery_item_id IS NULL OR p_fayuca_id IS NULL
   OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 999 THEN
  RAISE EXCEPTION 'Solicitud de recepción inválida';
 END IF;
 -- Orden de bloqueos: fayuca -> pedido -> entrega -> reserva -> inventario.
 SELECT distributor_id,ownership_mode,enabled INTO v_owner,v_mode,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN RAISE EXCEPTION 'Fayuca no activa'; END IF;
 IF v_mode='owned' AND nullif(btrim(p_paid_reference),'') IS NULL THEN
   RAISE EXCEPTION 'Inventario propio: indica la referencia del pago ya liquidado';
 END IF;

 SELECT oi.id INTO v_order_item
 FROM public.delivery_items di JOIN public.order_items oi ON oi.id=di.order_item_id
 WHERE di.id=p_delivery_item_id;
 IF v_order_item IS NULL THEN RAISE EXCEPTION 'Entrega inexistente'; END IF;
 PERFORM 1 FROM public.order_items oi WHERE oi.id=v_order_item FOR UPDATE;

 SELECT di.assignment_key, di.delivered_units, oi.perfume_id,
   o.user_id, ol.destination, ol.fayuca_id
 INTO v_delivery_key,v_units,v_perfume,v_order_owner,v_dest,v_line_fayuca
 FROM public.delivery_items di
 JOIN public.order_items oi ON oi.id=di.order_item_id
 JOIN public.orders o ON o.id=oi.order_id
 JOIN public.s35_order_lines ol ON ol.order_item_id=oi.id
 WHERE di.id=p_delivery_item_id AND o.status='confirmed'
 FOR UPDATE OF di;

 IF NOT FOUND OR v_order_owner IS DISTINCT FROM v_owner
   OR v_line_fayuca IS DISTINCT FROM p_fayuca_id
   OR v_dest NOT IN ('fayuca_restock','fayuca_extra')
   OR v_delivery_key IS DISTINCT FROM (v_order_item::text || ':perfume')
   OR v_units IS NULL OR v_units<1 THEN
   RAISE EXCEPTION 'Entrega incompatible con la Fayuca y el pedido confirmado';
 END IF;

 SELECT id INTO v_receipt FROM public.s35_receipts WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM public.s35_receipts
   WHERE id=v_receipt AND fayuca_id=p_fayuca_id AND order_item_id=v_order_item
     AND delivery_source_key=v_delivery_key AND quantity=p_quantity
     AND delivery_item_id=p_delivery_item_id
     AND reservation_id IS NOT DISTINCT FROM p_reservation_id) THEN
   RAISE EXCEPTION 'Idempotencia: operación diferente con la misma clave';
  END IF;
  IF EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=v_receipt) THEN
   RAISE EXCEPTION 'Recepción revertida: utiliza una clave de operación nueva para volver a recibir';
  END IF;
  RETURN v_receipt;
 END IF;

 -- Solo recepciones vigentes: una revertida permite volver a recibir.
 SELECT coalesce(sum(r.quantity),0)::integer INTO v_already
 FROM public.s35_receipts r WHERE r.fayuca_id=p_fayuca_id
   AND r.delivery_source_key=v_delivery_key
   AND NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id);
 IF v_already+p_quantity>v_units THEN
  RAISE EXCEPTION 'Recepción supera las unidades entregadas';
 END IF;

 -- Si existe apartado para esta Fayuca/aroma/partida, consumirlo;
 -- no permitir sustraer stock disponible saltando una reserva previa.
 IF p_reservation_id IS NOT NULL THEN
  SELECT * INTO v_res FROM public.s35_reservations
  WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR v_res.status<>'active'
   OR v_res.fayuca_id<>p_fayuca_id OR v_res.perfume_id<>v_perfume
   OR (v_res.order_item_id IS NOT NULL AND v_res.order_item_id<>v_order_item)
   OR v_res.quantity-v_res.fulfilled_quantity<p_quantity THEN
   RAISE EXCEPTION 'Apartado no coincide o no tiene suficientes unidades';
  END IF;
  UPDATE public.s35_reservations
   SET fulfilled_quantity=fulfilled_quantity+p_quantity,
       status=CASE WHEN fulfilled_quantity+p_quantity=quantity THEN 'fulfilled' ELSE 'active' END,
       order_item_id=coalesce(order_item_id,v_order_item),
       closed_at=CASE WHEN fulfilled_quantity+p_quantity=quantity THEN now() ELSE NULL END
   WHERE id=v_res.id;
 ELSIF EXISTS(SELECT 1 FROM public.s35_reservations
   WHERE fayuca_id=p_fayuca_id AND perfume_id=v_perfume AND status='active'
    AND (order_item_id IS NULL OR order_item_id=v_order_item)) THEN
  RAISE EXCEPTION 'Existe un apartado activo: selecciónalo para esta entrega';
 END IF;

 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=v_perfume FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand<p_quantity OR
    (p_reservation_id IS NULL AND v_stock.on_hand-v_stock.reserved<p_quantity)
    OR (p_reservation_id IS NOT NULL AND v_stock.reserved<p_quantity) THEN
  RAISE EXCEPTION 'Stock central insuficiente de %: captura la entrada o el conteo antes de entregar',
   (SELECT p.name FROM public.perfumes p WHERE p.id=v_perfume);
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand-p_quantity,
   reserved=reserved-CASE WHEN p_reservation_id IS NULL THEN 0 ELSE p_quantity END,
   updated_at=now() WHERE id=v_stock.id;
 INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
 VALUES(p_fayuca_id,v_perfume,p_quantity,0)
 ON CONFLICT (fayuca_id,perfume_id)
 DO UPDATE SET on_hand=public.s35_inventory.on_hand+EXCLUDED.on_hand,updated_at=now();

 INSERT INTO public.s35_receipts(fayuca_id,order_item_id,delivery_item_id,
  reservation_id,delivery_source_key,perfume_id,quantity,unit_cost_mxn,payment_reference,actor_id,idempotency_key)
 VALUES(p_fayuca_id,v_order_item,p_delivery_item_id,p_reservation_id,v_delivery_key,
  v_perfume,p_quantity,CASE WHEN v_mode='owned' THEN 200 ELSE 0 END,
  CASE WHEN v_mode='owned' THEN btrim(p_paid_reference) END,v_actor,p_request_id)
 RETURNING id INTO v_receipt;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(p_fayuca_id,v_perfume,'fayuca_receipt',p_quantity,v_actor,
   v_receipt::text,'Traslado central → Fayuca por pedido confirmado');
 RETURN v_receipt;
END $$;
REVOKE ALL ON FUNCTION public.s35_receive_order_delivery(uuid,uuid,integer,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
COMMIT;
