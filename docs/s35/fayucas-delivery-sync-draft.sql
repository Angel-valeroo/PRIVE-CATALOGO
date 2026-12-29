-- PRIVÉ S35 · "marcar entregado" y el inventario de la Fayuca en UNA transacción (BORRADOR).
-- Envuelve admin_set_delivery_units_v28 sin modificarla. Pedidos habituales y muestras no mueven stock.
BEGIN;
-- Renglones de Fayuca de un corte, para que administración los identifique antes de entregar.
CREATE OR REPLACE FUNCTION public.s35_admin_delivery_lines(p_cycle_id uuid)
RETURNS TABLE(order_item_id uuid, fayuca_name text, destination text, ownership_mode text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.assert_active_admin();
 RETURN QUERY SELECT ol.order_item_id,f.display_name,ol.destination,f.ownership_mode
 FROM public.s35_order_lines ol JOIN public.s35_fayucas f ON f.id=ol.fayuca_id
 JOIN public.order_items oi ON oi.id=ol.order_item_id JOIN public.orders o ON o.id=oi.order_id
 WHERE o.cycle_id=p_cycle_id AND o.status='confirmed';
END $$;

CREATE OR REPLACE FUNCTION public.s35_admin_set_delivery_units(
 p_delivery_keys text[],p_order_item_ids uuid[],p_units integer[],p_delivered boolean,
 p_paid_reference text DEFAULT NULL
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_total integer;
 v_line record;
 v_receipt record;
 v_owned integer;
 v_owned_fayuca uuid;
 v_delivery uuid;
 v_left integer;
 v_take integer;
 v_res record;
BEGIN
 PERFORM public.assert_active_admin();
 -- Fayuca primero, igual que ventas y apartados.
 PERFORM 1 FROM public.s35_fayucas f WHERE f.id IN (
  SELECT ol.fayuca_id FROM public.s35_order_lines ol WHERE ol.order_item_id=ANY(p_order_item_ids))
 ORDER BY f.id FOR UPDATE;

 IF p_delivered IS FALSE THEN
  -- Devuelve el inventario antes de quitar la marca; falla si la Fayuca ya lo vendió.
  FOR v_receipt IN SELECT r.id FROM unnest(p_delivery_keys,p_order_item_ids) k(key,item)
   JOIN public.s35_receipts r ON r.order_item_id=k.item AND r.delivery_source_key=k.key
   WHERE NOT EXISTS(SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id)
   ORDER BY r.perfume_id,r.created_at,r.id LOOP
   PERFORM public.s35_admin_reverse_receipt(v_receipt.id,gen_random_uuid(),'Entrega regresada a pendientes');
  END LOOP;
 END IF;

 -- Valida corte, cantidades vigentes y duplicados.
 v_total:=public.admin_set_delivery_units_v28(p_delivery_keys,p_order_item_ids,p_units,p_delivered);
 IF NOT p_delivered THEN RETURN v_total; END IF;

 -- Inventario propio: la primera caja se valida con el total de esta entrega.
 SELECT coalesce(sum(k.units),0)::integer,min(f.id::text)::uuid INTO v_owned,v_owned_fayuca
 FROM unnest(p_delivery_keys,p_order_item_ids,p_units) k(key,item,units)
 JOIN public.s35_order_lines ol ON ol.order_item_id=k.item
 JOIN public.s35_fayucas f ON f.id=ol.fayuca_id AND f.ownership_mode='owned'
 WHERE regexp_replace(k.key,':pending$','')=k.item::text||':perfume';
 IF v_owned>0 THEN
  IF EXISTS(SELECT 1 FROM public.s35_order_lines ol JOIN public.s35_fayucas f ON f.id=ol.fayuca_id
    WHERE ol.order_item_id=ANY(p_order_item_ids) AND f.ownership_mode='owned' AND f.id<>v_owned_fayuca) THEN
   RAISE EXCEPTION 'Entrega por separado cada Fayuca de inventario propio: su pago es distinto';
  END IF;
  IF v_owned<30 AND NOT EXISTS(SELECT 1 FROM public.s35_transfer_batches b WHERE b.fayuca_id=v_owned_fayuca)
   AND NOT EXISTS(SELECT 1 FROM public.s35_receipts r WHERE r.fayuca_id=v_owned_fayuca) THEN
   RAISE EXCEPTION 'La primera caja de inventario propio requiere al menos 30 perfumes';
  END IF;
 END IF;

 FOR v_line IN SELECT k.item,k.units,ol.fayuca_id,oi.perfume_id
  FROM unnest(p_delivery_keys,p_order_item_ids,p_units) k(key,item,units)
  JOIN public.s35_order_lines ol ON ol.order_item_id=k.item AND ol.destination<>'regular'
  JOIN public.order_items oi ON oi.id=k.item
  WHERE regexp_replace(k.key,':pending$','')=k.item::text||':perfume'
  ORDER BY oi.perfume_id,k.item LOOP
  SELECT di.id INTO v_delivery FROM public.delivery_items di WHERE di.assignment_key=v_line.item::text||':perfume';
  v_left:=v_line.units;
  -- Usa primero los apartados de esta partida, luego los libres más antiguos.
  FOR v_res IN SELECT r.id,r.quantity-r.fulfilled_quantity AS pending FROM public.s35_reservations r
   WHERE r.fayuca_id=v_line.fayuca_id AND r.perfume_id=v_line.perfume_id AND r.status='active'
    AND (r.order_item_id IS NULL OR r.order_item_id=v_line.item)
   ORDER BY (r.order_item_id IS NULL),r.created_at,r.id LOOP
   EXIT WHEN v_left=0;
   v_take:=least(v_left,v_res.pending);
   PERFORM public.s35_receive_order_delivery(v_line.fayuca_id,v_delivery,v_take,gen_random_uuid(),v_res.id,p_paid_reference);
   v_left:=v_left-v_take;
  END LOOP;
  IF v_left>0 THEN
   PERFORM public.s35_receive_order_delivery(v_line.fayuca_id,v_delivery,v_left,gen_random_uuid(),NULL,p_paid_reference);
  END IF;
 END LOOP;
 RETURN v_total;
END $$;

-- Invariante al confirmar la transacción: entregado = recibido por la Fayuca.
-- Impide que una pantalla antigua marque la entrega sin mover el inventario.
CREATE OR REPLACE FUNCTION public.s35_check_delivery_received()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_units integer; v_received integer;
BEGIN
 SELECT di.delivered_units INTO v_units FROM public.delivery_items di
 JOIN public.s35_order_lines ol ON ol.order_item_id=di.order_item_id AND ol.destination<>'regular'
 WHERE di.id=NEW.id AND di.assignment_key=di.order_item_id::text||':perfume';
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT coalesce(sum(r.quantity),0)::integer INTO v_received FROM public.s35_receipts r
 WHERE r.order_item_id=NEW.order_item_id
  AND NOT EXISTS(SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id);
 IF v_received IS DISTINCT FROM v_units THEN
  RAISE EXCEPTION 'Esta entrega es de una Fayuca y debe mover su inventario. Recarga la página de administración'
   USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS s35_delivery_received ON public.delivery_items;
CREATE CONSTRAINT TRIGGER s35_delivery_received AFTER INSERT OR UPDATE ON public.delivery_items
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.s35_check_delivery_received();

REVOKE ALL ON FUNCTION public.s35_check_delivery_received() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.s35_admin_delivery_lines(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_admin_set_delivery_units(text[],uuid[],integer[],boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_delivery_lines(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_admin_set_delivery_units(text[],uuid[],integer[],boolean,text) TO authenticated;
COMMIT;
