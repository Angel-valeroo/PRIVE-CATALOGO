-- PRIVÉ S35 · alta de Fayucas y captura de stock central (BORRADOR; solo administración).
BEGIN;
-- Alta o edición: una Fayuca por distribuidor. Repetir la misma solicitud no duplica.
CREATE OR REPLACE FUNCTION public.s35_admin_save_fayuca(
 p_distributor_id uuid, p_display_name text, p_ownership_mode text,
 p_enabled boolean, p_capacity integer DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_old public.s35_fayucas%ROWTYPE;
 v_id uuid;
 v_name text:=btrim(coalesce(p_display_name,''));
BEGIN
 PERFORM public.assert_active_admin();
 IF length(v_name) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'El nombre debe tener de 2 a 100 caracteres'; END IF;
 IF p_ownership_mode IS NULL OR p_ownership_mode NOT IN ('consignment','owned') OR p_enabled IS NULL THEN
  RAISE EXCEPTION 'Elige modalidad y estado de la Fayuca';
 END IF;
 IF p_capacity<1 THEN RAISE EXCEPTION 'La capacidad debe ser mayor a cero'; END IF;
 -- Bloquear el perfil serializa dos altas simultáneas del mismo distribuidor.
 PERFORM 1 FROM public.profiles p WHERE p.id=p_distributor_id AND p.role='distributor'
  AND (p.status='active' OR NOT p_enabled) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Selecciona una cuenta de distribuidor activa'; END IF;
 SELECT * INTO v_old FROM public.s35_fayucas f WHERE f.distributor_id=p_distributor_id FOR UPDATE;
 IF v_old.id IS NULL THEN
  INSERT INTO public.s35_fayucas(distributor_id,display_name,ownership_mode,enabled,capacity)
  VALUES(p_distributor_id,v_name,p_ownership_mode,p_enabled,p_capacity) RETURNING id INTO v_id;
  RETURN v_id;
 END IF;
 -- La modalidad define deuda y cobros: no cambia si ya hubo operación.
 IF v_old.ownership_mode<>p_ownership_mode AND (
   EXISTS(SELECT 1 FROM public.s35_movements m WHERE m.fayuca_id=v_old.id)
   OR EXISTS(SELECT 1 FROM public.s35_payments y WHERE y.fayuca_id=v_old.id)) THEN
  RAISE EXCEPTION 'Esta Fayuca ya tiene movimientos: su modalidad no puede cambiar';
 END IF;
 UPDATE public.s35_fayucas SET display_name=v_name,ownership_mode=p_ownership_mode,
  enabled=p_enabled,capacity=p_capacity,updated_at=now() WHERE id=v_old.id;
 RETURN v_old.id;
END $$;

-- receipt: suma piezas que llegaron. count: fija el físico contado y exige el saldo
-- que se veía en pantalla, para no pisar movimientos hechos mientras se contaba.
CREATE OR REPLACE FUNCTION public.s35_admin_record_central_stock(
 p_perfume_id uuid, p_mode text, p_quantity integer, p_request_id uuid,
 p_expected_on_hand integer DEFAULT NULL, p_note text DEFAULT NULL
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_old public.s35_central_entries%ROWTYPE;
 v_stock public.s35_inventory%ROWTYPE;
 v_new integer;
 v_note text:=nullif(btrim(p_note),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_request_id IS NULL OR p_mode IS NULL OR p_mode NOT IN ('receipt','count') OR p_quantity IS NULL
   OR p_quantity NOT BETWEEN (CASE WHEN p_mode='receipt' THEN 1 ELSE 0 END) AND 9999
   OR length(v_note)>500 THEN
  RAISE EXCEPTION 'Captura de stock inválida';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.perfumes p WHERE p.id=p_perfume_id) THEN RAISE EXCEPTION 'Perfume inexistente'; END IF;
 INSERT INTO public.s35_inventory(fayuca_id,perfume_id) VALUES(NULL,p_perfume_id)
 ON CONFLICT (fayuca_id,perfume_id) DO NOTHING;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=p_perfume_id FOR UPDATE;
 SELECT * INTO v_old FROM public.s35_central_entries e WHERE e.request_id=p_request_id;
 IF FOUND THEN
  IF v_old.perfume_id<>p_perfume_id OR v_old.mode<>p_mode OR v_old.quantity<>p_quantity THEN
   RAISE EXCEPTION 'La clave de operación ya fue utilizada para otra captura';
  END IF;
  RETURN v_old.new_on_hand;
 END IF;
 IF p_mode='count' AND p_expected_on_hand IS DISTINCT FROM v_stock.on_hand THEN
  RAISE EXCEPTION 'El stock central cambió a % piezas. Actualiza y vuelve a contar',v_stock.on_hand;
 END IF;
 v_new:=CASE WHEN p_mode='receipt' THEN v_stock.on_hand+p_quantity ELSE p_quantity END;
 IF v_new<v_stock.reserved THEN
  RAISE EXCEPTION 'Hay % piezas apartadas: libera apartados antes de registrar un conteo menor',v_stock.reserved;
 END IF;
 UPDATE public.s35_inventory SET on_hand=v_new,updated_at=now() WHERE id=v_stock.id;
 INSERT INTO public.s35_central_entries(request_id,perfume_id,mode,quantity,previous_on_hand,new_on_hand,note,actor_id)
 VALUES(p_request_id,p_perfume_id,p_mode,p_quantity,v_stock.on_hand,v_new,v_note,v_user);
 IF v_new<>v_stock.on_hand THEN
  INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
  VALUES(NULL,p_perfume_id,CASE WHEN p_mode='receipt' THEN 'central_receipt' ELSE 'central_adjustment' END,
   v_new-v_stock.on_hand,v_user,p_request_id::text,v_note);
 END IF;
 RETURN v_new;
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_save_fayuca(uuid,text,text,boolean,integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_admin_record_central_stock(uuid,text,integer,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_save_fayuca(uuid,text,text,boolean,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_admin_record_central_stock(uuid,text,integer,uuid,integer,text) TO authenticated;
COMMIT;
