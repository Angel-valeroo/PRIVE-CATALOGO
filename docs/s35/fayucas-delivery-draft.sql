-- PRIVÉ S35 · recepción enlazada al registro logístico REAL (BORRADOR).
-- Requiere: fayucas-schema-draft.sql y revisión integral en ambiente aislado.
-- Permite recepciones parciales: acumulado <= unidades entregadas por la logística.
-- No contabiliza muestras ni cambia delivery_items ni orders.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_receive_order_delivery(
 p_fayuca_id uuid, p_delivery_item_id uuid, p_quantity integer, p_request_id uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_actor uuid := auth.uid();
 v_receipt_id uuid;
 v_order_item_id uuid;
 v_order_user_id uuid;
 v_perfume_id uuid;
 v_delivery_key text;
 v_units integer;
 v_already_received integer;
 v_dest text;
 v_line_fayuca uuid;
 v_owner uuid;
 v_enabled boolean;
BEGIN
 IF v_actor IS NULL OR p_request_id IS NULL OR p_delivery_item_id IS NULL OR p_quantity IS NULL OR p_quantity < 1 THEN
  RAISE EXCEPTION 'Solicitud incompleta';
 END IF;
 PERFORM public.assert_active_admin();
 SELECT distributor_id,enabled INTO v_owner,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN
  RAISE EXCEPTION 'Fayuca no habilitada';
 END IF;

 -- Bloqueo de la entrega impide dos confirmaciones paralelas del mismo origen.
 SELECT di.order_item_id, di.assignment_key, di.delivered_units,
        oi.perfume_id, o.user_id, ol.destination, ol.fayuca_id
 INTO v_order_item_id, v_delivery_key, v_units, v_perfume_id,
      v_order_user_id, v_dest, v_line_fayuca
 FROM public.delivery_items di
 JOIN public.order_items oi ON oi.id=di.order_item_id
 JOIN public.orders o ON o.id=oi.order_id
 JOIN public.s35_order_lines ol ON ol.order_item_id=oi.id
 WHERE di.id=p_delivery_item_id AND o.status IN ('confirmed','reopened')
 FOR UPDATE OF di;

 IF NOT FOUND OR v_line_fayuca IS DISTINCT FROM p_fayuca_id
    OR v_order_user_id IS DISTINCT FROM v_owner
    OR v_dest NOT IN ('fayuca_restock','fayuca_extra')
    OR v_units IS NULL OR v_units < 1
    OR v_delivery_key IS NULL
    OR v_delivery_key <> v_order_item_id::text || ':perfume' THEN
  RAISE EXCEPTION 'Esta entrega no corresponde a un perfume autorizado de Fayuca';
 END IF;

 -- Repeticiones con el mismo identificador devuelven el asiento original.
 SELECT r.id INTO v_receipt_id FROM public.s35_receipts r
 WHERE r.idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS (SELECT 1 FROM public.s35_receipts r
   WHERE r.id=v_receipt_id AND r.delivery_source_key=v_delivery_key
     AND r.fayuca_id=p_fayuca_id AND r.quantity=p_quantity
     AND r.order_item_id=v_order_item_id) THEN
   RAISE EXCEPTION 'Identificador de recepción reutilizado para otra operación';
  END IF;
  RETURN v_receipt_id;
 END IF;
 -- El bloqueo FOR UPDATE sobre delivery_items serializa entregas parciales.
 SELECT COALESCE(sum(r.quantity),0)::integer INTO v_already_received
 FROM public.s35_receipts r
 WHERE r.delivery_source_key=v_delivery_key AND r.fayuca_id=p_fayuca_id;
 IF v_already_received + p_quantity > v_units THEN
  RAISE EXCEPTION 'La recepción excede las unidades entregadas';
 END IF;

 INSERT INTO public.s35_receipts
  (fayuca_id,order_item_id,delivery_item_id,delivery_source_key,
   perfume_id,quantity,actor_id,idempotency_key)
 VALUES (p_fayuca_id,v_order_item_id,p_delivery_item_id,
         v_delivery_key,v_perfume_id,p_quantity,v_actor,p_request_id)
 RETURNING id INTO v_receipt_id;

 INSERT INTO public.s35_inventory (fayuca_id,perfume_id,on_hand,reserved)
 VALUES (p_fayuca_id,v_perfume_id,p_quantity,0)
 ON CONFLICT (fayuca_id,perfume_id)
 DO UPDATE SET on_hand=public.s35_inventory.on_hand+EXCLUDED.on_hand,
               updated_at=now();

 INSERT INTO public.s35_movements (fayuca_id,perfume_id,kind,quantity,
                                  actor_id,external_ref,description)
 VALUES (p_fayuca_id,v_perfume_id,'fayuca_receipt',p_quantity,
         v_actor,v_receipt_id::text,'Recepción de entrega confirmada');

 RETURN v_receipt_id;
END $$;
REVOKE ALL ON FUNCTION public.s35_receive_order_delivery(uuid,uuid,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_receive_order_delivery(uuid,uuid,integer,uuid) TO authenticated;
COMMIT;
