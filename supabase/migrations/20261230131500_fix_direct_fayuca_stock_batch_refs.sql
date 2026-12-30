-- S35.14: allow Stock directo to register multiple perfumes in one batch.
-- The batch request remains idempotent, while each movement gets its own
-- external_ref so UNIQUE(kind, external_ref) is not violated.

CREATE OR REPLACE FUNCTION public.s35_admin_add_direct_fayuca_stock(
 p_fayuca_id uuid, p_lines jsonb, p_request_id uuid, p_note text DEFAULT NULL
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid(); v_f public.s35_fayucas%ROWTYPE; v_line jsonb;
 v_perfume uuid; v_qty integer; v_index integer; v_total integer:=0;
 v_note text:=nullif(btrim(p_note),''); v_ref text;
BEGIN
 PERFORM public.assert_active_admin();
 IF p_request_id IS NULL OR jsonb_typeof(p_lines)<>'array' OR jsonb_array_length(p_lines)=0
   OR jsonb_array_length(p_lines)>150 OR length(v_note)>500 THEN
  RAISE EXCEPTION 'Captura de stock directo inválida';
 END IF;
 SELECT * INTO v_f FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_f.enabled THEN RAISE EXCEPTION 'La Fayuca no está habilitada'; END IF;

 -- Idempotencia del lote: reconoce el formato anterior y el nuevo por línea.
 IF EXISTS(
   SELECT 1 FROM public.s35_movements
   WHERE kind='fayuca_receipt'
     AND (external_ref=p_request_id::text OR external_ref LIKE p_request_id::text || ':%')
 ) THEN
  RETURN (
    SELECT coalesce(sum(quantity),0) FROM public.s35_movements
    WHERE kind='fayuca_receipt'
      AND (external_ref=p_request_id::text OR external_ref LIKE p_request_id::text || ':%')
  );
 END IF;

 FOR v_line, v_index IN
   SELECT value, ordinality::integer
   FROM jsonb_array_elements(p_lines) WITH ORDINALITY
 LOOP
  v_perfume:=(v_line->>'perfume_id')::uuid;
  v_qty:=(v_line->>'quantity')::integer;
  IF v_qty IS NULL OR v_qty<1 OR v_qty>9999
     OR NOT EXISTS(SELECT 1 FROM public.perfumes WHERE id=v_perfume) THEN
   RAISE EXCEPTION 'Perfume o cantidad inválidos';
  END IF;

  v_ref:=p_request_id::text || ':' || v_index::text;

  INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
   VALUES(p_fayuca_id,v_perfume,v_qty,0)
   ON CONFLICT (fayuca_id,perfume_id) DO UPDATE
   SET on_hand=public.s35_inventory.on_hand+EXCLUDED.on_hand,updated_at=now();

  INSERT INTO public.s35_movements(
    fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description
  ) VALUES(
    p_fayuca_id,v_perfume,'fayuca_receipt',v_qty,v_user,v_ref,
    coalesce(v_note,'Stock directo externo')
  );
  v_total:=v_total+v_qty;
 END LOOP;
 RETURN v_total;
END $$;

REVOKE ALL ON FUNCTION public.s35_admin_add_direct_fayuca_stock(uuid,jsonb,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_add_direct_fayuca_stock(uuid,jsonb,uuid,text) TO authenticated;
