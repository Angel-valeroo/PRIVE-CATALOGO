-- PRIVÉ S35 · clasificación de partidas del pedido mixto.
-- BORRADOR: solo activar junto al flujo final de confirmación y entregas.
-- No agrega otro pedido, no revela claves privadas y no crea muestras sueltas.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_set_order_destination(
 p_order_item_id uuid, p_destination text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=auth.uid();
 v_owner uuid;
 v_role text;
 v_status text;
 v_perfume uuid;
 v_qty integer;
 v_samples integer;
 v_fayuca uuid;
 v_enabled boolean;
BEGIN
 IF v_actor IS NULL OR p_order_item_id IS NULL OR p_destination IS NULL
    OR p_destination NOT IN ('regular','fayuca_restock','fayuca_extra') THEN
  RAISE EXCEPTION 'Destino de pedido inválido';
 END IF;
 SELECT p.role::text INTO v_role FROM public.profiles p
 WHERE p.id=v_actor AND p.status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta inactiva'; END IF;
 SELECT o.user_id,o.status::text,oi.perfume_id,oi.quantity,oi.sample_quantity
 INTO v_owner,v_status,v_perfume,v_qty,v_samples
 FROM public.order_items oi JOIN public.orders o ON o.id=oi.order_id
 WHERE oi.id=p_order_item_id FOR UPDATE OF o,oi;
 IF NOT FOUND THEN RAISE EXCEPTION 'Partida no encontrada'; END IF;
 IF v_actor<>v_owner AND v_role<>'admin' THEN
  RAISE EXCEPTION 'No puedes modificar partidas de otra cuenta';
 END IF;
 IF v_status NOT IN ('draft','reopened') THEN
  RAISE EXCEPTION 'Solo se permite cambiar el destino antes de confirmar el pedido';
 END IF;
 IF v_qty IS NULL OR v_qty<1 OR v_samples IS NULL OR v_samples<0 THEN
  RAISE EXCEPTION 'Partida sin perfume padre válido';
 END IF;

 -- En un pedido reabierto, lo ya entregado conserva su origen (habitual o Fayuca).
 IF p_destination IS DISTINCT FROM coalesce((SELECT ol.destination FROM public.s35_order_lines ol
    WHERE ol.order_item_id=p_order_item_id),'regular')
  AND (EXISTS (SELECT 1 FROM public.delivery_items di WHERE di.order_item_id=p_order_item_id
     AND di.assignment_key=p_order_item_id::text||':perfume')
   OR EXISTS (SELECT 1 FROM public.s35_receipts r WHERE r.order_item_id=p_order_item_id
     AND NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id))) THEN
  RAISE EXCEPTION 'S35: partida ya entregada. Regresa primero la entrega a pendientes';
 END IF;

 IF p_destination='regular' THEN
  DELETE FROM public.s35_order_lines WHERE order_item_id=p_order_item_id;
  RETURN 'regular';
 END IF;
 SELECT f.id,f.enabled INTO v_fayuca,v_enabled FROM public.s35_fayucas f
 WHERE f.distributor_id=v_owner FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN
  RAISE EXCEPTION 'Esta cuenta no tiene Fayuca habilitada';
 END IF;
 IF v_samples>1 THEN
  RAISE EXCEPTION 'Máximo una muestra vinculada por partida de Fayuca';
 END IF;
 -- El identificador de la partida se conserva. No divide el pedido.
 INSERT INTO public.s35_order_lines(order_item_id,fayuca_id,destination)
 VALUES(p_order_item_id,v_fayuca,p_destination)
 ON CONFLICT(order_item_id) DO UPDATE
 SET fayuca_id=EXCLUDED.fayuca_id,destination=EXCLUDED.destination;
 RETURN p_destination;
END $$;

CREATE OR REPLACE FUNCTION public.s35_my_order_destinations(p_order_id uuid)
RETURNS TABLE(order_item_id uuid, destination text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=auth.uid();
 v_role text;
BEGIN
 SELECT p.role::text INTO v_role FROM public.profiles p
 WHERE p.id=v_actor AND p.status='active';
 IF v_role IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.orders o WHERE o.id=p_order_id
  AND (o.user_id=v_actor OR v_role='admin')
 ) THEN
  RAISE EXCEPTION 'Pedido no autorizado';
 END IF;
 RETURN QUERY
 SELECT oi.id,COALESCE(ol.destination,'regular')
 FROM public.order_items oi
 JOIN public.orders o ON o.id=oi.order_id
 LEFT JOIN public.s35_order_lines ol ON ol.order_item_id=oi.id
 WHERE o.id=p_order_id
 ORDER BY oi.created_at,oi.id;
END $$;

REVOKE ALL ON FUNCTION public.s35_set_order_destination(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_my_order_destinations(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_set_order_destination(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_my_order_destinations(uuid) TO authenticated;
COMMIT;
