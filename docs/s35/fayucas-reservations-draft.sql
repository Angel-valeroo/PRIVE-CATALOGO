-- PRIVÉ S35 · apartado central y liberación, borrador aislado.
-- No se entrega ni mueve stock físico desde estas funciones.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_reserve_central(
 p_fayuca_id uuid,p_perfume_id uuid,p_quantity integer,p_request_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_owner uuid;
 v_enabled boolean;
 v_stock public.s35_inventory%ROWTYPE;
 v_id uuid;
BEGIN
 IF v_user IS NULL OR p_request_id IS NULL OR p_perfume_id IS NULL
 OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 999 THEN
  RAISE EXCEPTION 'Solicitud de apartado inválida';
 END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta inactiva'; END IF;
 SELECT distributor_id,enabled INTO v_owner,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled OR (v_user<>v_owner AND v_role<>'admin') THEN
  RAISE EXCEPTION 'Fayuca no autorizada';
 END IF;
 SELECT id INTO v_id FROM public.s35_reservations WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM public.s35_reservations
    WHERE id=v_id AND fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id
      AND quantity=p_quantity) THEN
   RAISE EXCEPTION 'Identificador de apartado ya utilizado';
  END IF;
  RETURN v_id;
 END IF;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=p_perfume_id FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand-v_stock.reserved<p_quantity THEN
  RAISE EXCEPTION 'Stock central disponible insuficiente';
 END IF;
 UPDATE public.s35_inventory SET reserved=reserved+p_quantity,updated_at=now()
 WHERE id=v_stock.id;
 INSERT INTO public.s35_reservations
  (fayuca_id,perfume_id,quantity,requested_by,idempotency_key)
 VALUES(p_fayuca_id,p_perfume_id,p_quantity,v_user,p_request_id)
 RETURNING id INTO v_id;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref)
 VALUES(p_fayuca_id,p_perfume_id,'reservation',p_quantity,v_user,v_id::text);
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.s35_release_central_reservation(p_reservation_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_r public.s35_reservations%ROWTYPE;
 v_owner uuid;
 v_stock public.s35_inventory%ROWTYPE;
 v_remaining integer;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta no autorizada'; END IF;
 -- Misma secuencia de bloqueos que apartado: Fayuca antes que inventario.
 SELECT f.distributor_id INTO v_owner FROM public.s35_reservations r
 JOIN public.s35_fayucas f ON f.id=r.fayuca_id WHERE r.id=p_reservation_id;
 IF NOT FOUND OR (v_user<>v_owner AND v_role<>'admin') THEN
  RAISE EXCEPTION 'Apartado no autorizado';
 END IF;
 PERFORM 1 FROM public.s35_fayucas WHERE distributor_id=v_owner FOR UPDATE;
 SELECT * INTO v_r FROM public.s35_reservations WHERE id=p_reservation_id FOR UPDATE;
 IF v_r.status='released' THEN RETURN false; END IF;
 IF v_r.status<>'active' THEN RAISE EXCEPTION 'El apartado ya fue entregado'; END IF;
 v_remaining:=v_r.quantity-v_r.fulfilled_quantity;
 IF v_remaining < 1 THEN RAISE EXCEPTION 'Este apartado no tiene unidades por liberar'; END IF;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=v_r.perfume_id FOR UPDATE;
 IF NOT FOUND OR v_stock.reserved<v_remaining THEN
  RAISE EXCEPTION 'Inconsistencia de apartado central';
 END IF;
 UPDATE public.s35_inventory SET reserved=reserved-v_remaining,updated_at=now()
 WHERE id=v_stock.id;
 UPDATE public.s35_reservations SET status='released',closed_at=now()
 WHERE id=v_r.id;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref)
 VALUES(v_r.fayuca_id,v_r.perfume_id,'reservation_release',-v_remaining,
 v_user,v_r.id::text);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.s35_reserve_central(uuid,uuid,integer,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_release_central_reservation(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_reserve_central(uuid,uuid,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_release_central_reservation(uuid) TO authenticated;
COMMIT;
