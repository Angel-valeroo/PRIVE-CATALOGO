-- PRIVÉ S35: reversión íntegra y auditable de recepciones (BORRADOR).
-- Requiere esquema S35, jamás borrar s35_receipts. No revertir inventario vendido.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_admin_reverse_receipt(
 p_receipt_id uuid, p_request_id uuid, p_reason text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_receipt public.s35_receipts%ROWTYPE;
 v_reversal uuid;
 v_fayuca_stock public.s35_inventory%ROWTYPE;
 v_central_stock public.s35_inventory%ROWTYPE;
 v_reservation public.s35_reservations%ROWTYPE;
 v_reason text:=nullif(btrim(p_reason),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_receipt_id IS NULL OR p_request_id IS NULL OR v_reason IS NULL
    OR length(v_reason) NOT BETWEEN 8 AND 500 THEN
  RAISE EXCEPTION 'Indica una recepción, clave de operación y motivo (8 a 500 caracteres)';
 END IF;
 -- Orden de bloqueo: fayuca > recibo > inventarios, igual que recepción.
 PERFORM 1 FROM public.s35_fayucas f
 JOIN public.s35_receipts r ON r.fayuca_id=f.id
 WHERE r.id=p_receipt_id FOR UPDATE OF f;
 IF NOT FOUND THEN RAISE EXCEPTION 'Recepción no encontrada'; END IF;
 SELECT * INTO v_receipt FROM public.s35_receipts WHERE id=p_receipt_id FOR UPDATE;
 SELECT id INTO v_reversal FROM public.s35_receipt_reversals
 WHERE receipt_id=p_receipt_id OR idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals
   WHERE id=v_reversal AND receipt_id=p_receipt_id
     AND idempotency_key=p_request_id AND reason=v_reason) THEN
    RAISE EXCEPTION 'Recepción ya revertida o identificador de operación reutilizado';
  END IF;
  RETURN v_reversal;
 END IF;
 -- No hay reversión financiera automática; solo inventario de consignación.
 IF NOT EXISTS (SELECT 1 FROM public.s35_fayucas f
  WHERE f.id=v_receipt.fayuca_id AND f.ownership_mode='consignment') THEN
   RAISE EXCEPTION 'La recepción de inventario propio requiere conciliación financiera';
 END IF;
 -- Para un corte archivado, un ajuste posterior necesita proceso de conciliación aparte.
 IF v_receipt.order_item_id IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id=oi.order_id
  JOIN public.delivery_cycles dc ON dc.cycle_id=o.cycle_id
  WHERE oi.id=v_receipt.order_item_id AND dc.archived_at IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Corte archivado: requiere proceso de ajuste posterior, no reversión logística';
 END IF;

 IF v_receipt.reservation_id IS NOT NULL THEN
  SELECT * INTO v_reservation FROM public.s35_reservations
  WHERE id=v_receipt.reservation_id FOR UPDATE;
  IF NOT FOUND OR v_reservation.status='released'
   OR v_reservation.fulfilled_quantity<v_receipt.quantity
   OR v_reservation.fayuca_id<>v_receipt.fayuca_id
   OR v_reservation.perfume_id<>v_receipt.perfume_id THEN
   RAISE EXCEPTION 'No puede restaurarse el apartado original';
  END IF;
 END IF;
 SELECT * INTO v_central_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=v_receipt.perfume_id FOR UPDATE;
 SELECT * INTO v_fayuca_stock FROM public.s35_inventory
 WHERE fayuca_id=v_receipt.fayuca_id AND perfume_id=v_receipt.perfume_id FOR UPDATE;
 IF NOT FOUND OR v_fayuca_stock.on_hand-v_fayuca_stock.reserved<v_receipt.quantity THEN
   RAISE EXCEPTION 'La Fayuca no conserva suficientes unidades disponibles; concilia ventas antes de revertir';
 END IF;
 IF v_central_stock.id IS NULL THEN
   RAISE EXCEPTION 'No existe fila de inventario central para este aroma';
 END IF;
 UPDATE public.s35_inventory
 SET on_hand=on_hand-v_receipt.quantity,updated_at=now()
 WHERE id=v_fayuca_stock.id;
 UPDATE public.s35_inventory
 SET on_hand=on_hand+v_receipt.quantity,
     reserved=reserved+CASE WHEN v_receipt.reservation_id IS NULL THEN 0 ELSE v_receipt.quantity END,
     updated_at=now()
 WHERE id=v_central_stock.id;
 IF v_receipt.reservation_id IS NOT NULL THEN
  UPDATE public.s35_reservations
  SET fulfilled_quantity=fulfilled_quantity-v_receipt.quantity,
      status='active',closed_at=NULL
  WHERE id=v_receipt.reservation_id;
 END IF;
 INSERT INTO public.s35_receipt_reversals(
  receipt_id,fayuca_id,perfume_id,quantity,reason,actor_id,idempotency_key
 ) VALUES (
  v_receipt.id,v_receipt.fayuca_id,v_receipt.perfume_id,v_receipt.quantity,
  v_reason,v_user,p_request_id
 ) RETURNING id INTO v_reversal;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(v_receipt.fayuca_id,v_receipt.perfume_id,'receipt_reversal',-v_receipt.quantity,
  v_user,v_reversal::text,v_reason);
 RETURN v_reversal;
END $$;
-- INTERNA: se usa al regresar una entrega a pendientes (s35_admin_set_delivery_units).
REVOKE ALL ON FUNCTION public.s35_admin_reverse_receipt(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
COMMIT;
