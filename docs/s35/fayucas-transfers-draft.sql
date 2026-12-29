-- PRIVÉ S35 · transferencia de inventario central a Fayuca (BORRADOR).
-- No ejecutar en producción sin migración ensayada y stock central conciliado.
-- El administrador confirma que las piezas propias ya fueron liquidadas.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_admin_transfer_stock(
 p_fayuca_id uuid, p_lines jsonb, p_request_id uuid, p_paid_reference text DEFAULT NULL
) RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_owner uuid;
 v_mode text;
 v_enabled boolean;
 v_item record;
 v_line jsonb;
 v_ids uuid[]:=array[]::uuid[];
 v_id uuid;
 v_total integer:=0;
 v_prior integer;
 v_existing integer;
 v_stock public.s35_inventory%ROWTYPE;
 v_paid text:=NULLIF(btrim(p_paid_reference),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_fayuca_id IS NULL OR p_request_id IS NULL OR jsonb_typeof(p_lines)<>'array'
   OR jsonb_array_length(p_lines)<1 OR jsonb_array_length(p_lines)>150 THEN
  RAISE EXCEPTION 'Transferencia inválida';
 END IF;
 SELECT distributor_id,ownership_mode,enabled INTO v_owner,v_mode,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN RAISE EXCEPTION 'Fayuca no activa'; END IF;

 -- Reintentos se resuelven por lote: todos los renglones comparten un request_id
 -- en el movimiento, con referencia secuencial. 
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));
 IF EXISTS(SELECT 1 FROM public.s35_transfers t
   WHERE t.idempotency_key=p_request_id) THEN
  RAISE EXCEPTION 'La solicitud ya fue procesada: consulta el historial antes de reintentar';
 END IF;

 CREATE TEMP TABLE IF NOT EXISTS pg_temp.s35_transfer_request (
   perfume_id uuid PRIMARY KEY, quantity integer NOT NULL
 ) ON COMMIT DROP;
 TRUNCATE TABLE pg_temp.s35_transfer_request;
 FOR v_line IN SELECT value FROM pg_catalog.jsonb_array_elements(p_lines) LOOP
  IF coalesce(v_line->>'perfume_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR coalesce(v_line->>'quantity','') !~ '^[0-9]{1,4}$' THEN
   RAISE EXCEPTION 'Perfume o cantidad inválidos';
  END IF;
  IF (v_line->>'quantity')::integer NOT BETWEEN 1 AND 999 THEN
   RAISE EXCEPTION 'Cantidad fuera de rango';
  END IF;
  INSERT INTO pg_temp.s35_transfer_request(perfume_id,quantity)
  VALUES ((v_line->>'perfume_id')::uuid,(v_line->>'quantity')::integer);
  v_total:=v_total+(v_line->>'quantity')::integer;
 END LOOP;
 IF v_mode='owned' THEN
  IF v_paid IS NULL THEN RAISE EXCEPTION 'Confirma referencia del pago liquidado'; END IF;
  SELECT COUNT(*) INTO v_prior FROM public.s35_transfers WHERE fayuca_id=p_fayuca_id;
  IF v_prior=0 AND v_total<30 THEN
   RAISE EXCEPTION 'La primera caja de inventario propio requiere al menos 30 perfumes';
  END IF;
 END IF;

 FOR v_item IN SELECT perfume_id,quantity FROM pg_temp.s35_transfer_request ORDER BY perfume_id LOOP
  IF NOT EXISTS (SELECT 1 FROM public.perfumes WHERE id=v_item.perfume_id) THEN
   RAISE EXCEPTION 'Perfume inexistente';
  END IF;
  SELECT * INTO v_stock FROM public.s35_inventory
   WHERE fayuca_id IS NULL AND perfume_id=v_item.perfume_id FOR UPDATE;
  IF NOT FOUND OR v_stock.on_hand-v_stock.reserved < v_item.quantity THEN
   RAISE EXCEPTION 'Stock central insuficiente para %',v_item.perfume_id;
  END IF;
  UPDATE public.s35_inventory SET on_hand=on_hand-v_item.quantity,updated_at=now()
  WHERE id=v_stock.id;
  INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
  VALUES(p_fayuca_id,v_item.perfume_id,v_item.quantity,0)
  ON CONFLICT (fayuca_id,perfume_id)
  DO UPDATE SET on_hand=public.s35_inventory.on_hand+excluded.on_hand,updated_at=now();

  INSERT INTO public.s35_transfers(fayuca_id,perfume_id,quantity,ownership_mode,
    unit_cost_mxn,payment_reference,actor_id,idempotency_key)
  VALUES(p_fayuca_id,v_item.perfume_id,v_item.quantity,v_mode,
    CASE WHEN v_mode='owned' THEN 200 ELSE 0 END,
    CASE WHEN v_mode='owned' THEN v_paid ELSE NULL END,v_user,
    pg_catalog.gen_random_uuid()) RETURNING id INTO v_id;
  v_ids:=pg_catalog.array_append(v_ids,v_id);
  INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
  VALUES(p_fayuca_id,v_item.perfume_id,'fayuca_receipt',v_item.quantity,
    v_user,v_id::text,'Transferencia de almacén / solicitud '||p_request_id::text);
 END LOOP;
 RETURN v_ids;
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_transfer_stock(uuid,jsonb,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_transfer_stock(uuid,jsonb,uuid,text) TO authenticated;
COMMIT;
