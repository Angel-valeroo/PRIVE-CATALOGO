-- PRIVÉ S35: borrador transaccional (aplicar DESPUÉS de fayucas-schema-draft.sql).
-- No activa Fayucas por sí solo. Autorización verificada en DB, no en interfaz.
BEGIN;

CREATE OR REPLACE FUNCTION public.s35_register_sale(
 p_fayuca_id uuid, p_perfume_id uuid, p_quantity integer, p_request_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid := auth.uid();
 v_role text;
 v_owner uuid;
 v_mode text;
 v_enabled boolean;
 v_sale uuid;
 v_stock public.s35_inventory%ROWTYPE;
BEGIN
 IF v_user IS NULL OR p_quantity IS NULL OR p_quantity < 1 OR p_request_id IS NULL THEN
   RAISE EXCEPTION 'Solicitud inválida';
 END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta no autorizada'; END IF;
 -- Serializa ventas y pagos por Fayuca.
 SELECT distributor_id, ownership_mode, enabled INTO v_owner, v_mode, v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled OR (v_user <> v_owner AND v_role <> 'admin') THEN
   RAISE EXCEPTION 'Fayuca no autorizada';
 END IF;
 SELECT id INTO v_sale FROM public.s35_sales WHERE idempotency_key=p_request_id;
 IF FOUND THEN
   IF NOT EXISTS(SELECT 1 FROM public.s35_sales
    WHERE id=v_sale AND fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id AND quantity=p_quantity) THEN
     RAISE EXCEPTION 'La clave de operación ya fue utilizada para otra venta';
   END IF;
   RETURN v_sale;
 END IF;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand - v_stock.reserved < p_quantity THEN
   RAISE EXCEPTION 'Existencias insuficientes';
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand-p_quantity, updated_at=now() WHERE id=v_stock.id;
 INSERT INTO public.s35_sales(fayuca_id,perfume_id,quantity,unit_cost_mxn,actor_id,idempotency_key)
 VALUES(p_fayuca_id,p_perfume_id,p_quantity,
   CASE WHEN v_mode='consignment' THEN 250 ELSE 0 END,v_user,p_request_id) RETURNING id INTO v_sale;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref)
 VALUES(p_fayuca_id,p_perfume_id,'fayuca_sale',-p_quantity,v_user,v_sale::text);
 RETURN v_sale;
END $$;

CREATE OR REPLACE FUNCTION public.s35_register_payment(
 p_fayuca_id uuid, p_amount_mxn numeric, p_request_id uuid, p_reference text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_mode text;
 v_payment uuid;
 v_debt numeric;
BEGIN
 IF v_user IS NULL OR p_amount_mxn IS NULL OR p_amount_mxn <= 0 OR p_request_id IS NULL THEN
  RAISE EXCEPTION 'Solicitud inválida';
 END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Solo administración registra abonos'; END IF;
 SELECT ownership_mode INTO v_mode
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 -- Una Fayuca suspendida deja de operar, pero su adeudo se puede seguir cobrando.
 IF NOT FOUND OR v_mode <> 'consignment' THEN
  RAISE EXCEPTION 'Fayuca sin consignación';
 END IF;
 SELECT id INTO v_payment FROM public.s35_payments WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM public.s35_payments
    WHERE id=v_payment AND fayuca_id=p_fayuca_id AND amount_mxn=p_amount_mxn) THEN
   RAISE EXCEPTION 'La clave de operación ya fue utilizada para otro abono';
  END IF;
  RETURN v_payment;
 END IF;
 SELECT COALESCE((SELECT SUM(s.quantity*s.unit_cost_mxn) FROM public.s35_sales s WHERE s.fayuca_id=p_fayuca_id
       AND NOT EXISTS(SELECT 1 FROM public.s35_sale_reversals x WHERE x.sale_id=s.id)),0)
     - COALESCE((SELECT SUM(amount_mxn) FROM public.s35_payments WHERE fayuca_id=p_fayuca_id),0)
 INTO v_debt;
 IF p_amount_mxn > v_debt THEN RAISE EXCEPTION 'El abono excede el saldo pendiente'; END IF;
 INSERT INTO public.s35_payments(fayuca_id,amount_mxn,reference,actor_id,idempotency_key)
 VALUES(p_fayuca_id,p_amount_mxn, NULLIF(btrim(p_reference),''),v_user,p_request_id) RETURNING id INTO v_payment;
 RETURN v_payment;
END $$;

REVOKE ALL ON FUNCTION public.s35_register_sale(uuid,uuid,integer,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.s35_register_payment(uuid,numeric,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.s35_register_sale(uuid,uuid,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_register_payment(uuid,numeric,uuid,text) TO authenticated;
COMMIT;
