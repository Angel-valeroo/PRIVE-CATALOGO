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
 v_stock public.s35_inventory%ROWTYPE;
 v_batch uuid;
 v_old record;
 v_old_lines jsonb;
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

 -- La Fayuca queda bloqueada; solicitudes iguales no pueden entrelazarse.
 -- El lote completo se valida y persiste de forma atómica.
 SELECT b.id,b.lines,b.paid_reference,b.fayuca_id INTO v_old
 FROM public.s35_transfer_batches b WHERE b.request_id=p_request_id;
 IF FOUND THEN
  IF v_old.fayuca_id IS DISTINCT FROM p_fayuca_id
    OR v_old.lines IS DISTINCT FROM p_lines
    OR v_old.paid_reference IS DISTINCT FROM v_paid THEN
   RAISE EXCEPTION 'La clave de operación pertenece a otra transferencia';
  END IF;
  SELECT COALESCE(array_agg(t.id ORDER BY t.perfume_id),array[]::uuid[]) INTO v_ids
  FROM public.s35_transfers t WHERE t.batch_id=v_old.id;
  RETURN v_ids;
 END IF;

 -- Validación completa, sin tablas temporales compartidas.
 IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_lines) e
  WHERE pg_catalog.jsonb_typeof(e.value)<>'object'
    OR coalesce(e.value->>'perfume_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR coalesce(e.value->>'quantity','') !~ '^[0-9]{1,3}$'
    OR (e.value->>'quantity')::integer NOT BETWEEN 1 AND 999) THEN
  RAISE EXCEPTION 'Perfume o cantidad inválidos';
 END IF;
 IF (SELECT count(DISTINCT (e.value->>'perfume_id')::uuid)
     FROM pg_catalog.jsonb_array_elements(p_lines) e) <> pg_catalog.jsonb_array_length(p_lines) THEN
  RAISE EXCEPTION 'Perfumes repetidos dentro de la transferencia';
 END IF;
 SELECT sum((e.value->>'quantity')::integer)::integer INTO v_total
 FROM pg_catalog.jsonb_array_elements(p_lines) e;
 IF v_mode='owned' THEN
  IF v_paid IS NULL THEN RAISE EXCEPTION 'Confirma referencia del pago liquidado'; END IF;
  SELECT (SELECT count(*) FROM public.s35_transfer_batches WHERE fayuca_id=p_fayuca_id)
   +(SELECT count(*) FROM public.s35_receipts WHERE fayuca_id=p_fayuca_id) INTO v_prior;
  IF v_prior=0 AND v_total<30 THEN
   RAISE EXCEPTION 'La primera caja de inventario propio requiere al menos 30 perfumes';
  END IF;
 END IF;

 INSERT INTO public.s35_transfer_batches(fayuca_id,request_id,lines,paid_reference,actor_id)
 VALUES(p_fayuca_id,p_request_id,p_lines,v_paid,v_user) RETURNING id INTO v_batch;
 FOR v_item IN SELECT (e.value->>'perfume_id')::uuid AS perfume_id,
  (e.value->>'quantity')::integer AS quantity
 FROM pg_catalog.jsonb_array_elements(p_lines) e ORDER BY 1 LOOP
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

  INSERT INTO public.s35_transfers(batch_id,fayuca_id,perfume_id,quantity,ownership_mode,
    unit_cost_mxn,payment_reference,actor_id,idempotency_key)
  VALUES(v_batch,p_fayuca_id,v_item.perfume_id,v_item.quantity,v_mode,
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
