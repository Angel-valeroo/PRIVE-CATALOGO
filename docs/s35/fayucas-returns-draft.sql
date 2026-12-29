-- PRIVÉ S35 · resumen de "Mi Fayuca" y devolución de piezas no vendidas (BORRADOR).
BEGIN;
CREATE TABLE public.s35_returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK (quantity > 0),
 note text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX s35_returns_fayuca_idx ON public.s35_returns(fayuca_id,created_at DESC);
ALTER TABLE public.s35_returns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.s35_returns FROM anon,authenticated;
GRANT SELECT ON public.s35_returns TO authenticated;
CREATE POLICY s35_returns_select ON public.s35_returns FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f
 JOIN public.profiles p ON p.id=(SELECT auth.uid()) AND p.status='active'
 WHERE f.id=fayuca_id AND (f.distributor_id=p.id OR p.role='admin')));

-- Administración confirma que recibió las piezas: Fayuca → almacén central. No toca deuda ni ventas.
-- Se permite con la Fayuca suspendida, para poder recoger su mercancía.
CREATE OR REPLACE FUNCTION public.s35_admin_return_stock(
 p_fayuca_id uuid,p_perfume_id uuid,p_quantity integer,p_request_id uuid,p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_mode text;
 v_old public.s35_returns%ROWTYPE;
 v_stock public.s35_inventory%ROWTYPE;
 v_id uuid;
 v_note text:=nullif(btrim(p_note),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_perfume_id IS NULL OR p_request_id IS NULL OR p_quantity IS NULL
   OR p_quantity NOT BETWEEN 1 AND 9999 OR length(v_note)>500 THEN
  RAISE EXCEPTION 'Devolución inválida';
 END IF;
 SELECT ownership_mode INTO v_mode FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Fayuca no encontrada'; END IF;
 IF v_mode<>'consignment' THEN
  RAISE EXCEPTION 'El inventario propio ya está pagado: su devolución requiere conciliación financiera';
 END IF;
 SELECT * INTO v_old FROM public.s35_returns WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF v_old.fayuca_id<>p_fayuca_id OR v_old.perfume_id<>p_perfume_id OR v_old.quantity<>p_quantity THEN
   RAISE EXCEPTION 'La clave de operación ya fue utilizada para otra devolución';
  END IF;
  RETURN v_old.id;
 END IF;
 -- Central antes que Fayuca, igual que la reversión de entregas.
 INSERT INTO public.s35_inventory(fayuca_id,perfume_id) VALUES(NULL,p_perfume_id)
 ON CONFLICT (fayuca_id,perfume_id) DO NOTHING;
 PERFORM 1 FROM public.s35_inventory WHERE fayuca_id IS NULL AND perfume_id=p_perfume_id FOR UPDATE;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand-v_stock.reserved<p_quantity THEN
  RAISE EXCEPTION 'La Fayuca no tiene suficientes piezas sin vender';
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand-p_quantity,updated_at=now() WHERE id=v_stock.id;
 UPDATE public.s35_inventory SET on_hand=on_hand+p_quantity,updated_at=now()
 WHERE fayuca_id IS NULL AND perfume_id=p_perfume_id;
 INSERT INTO public.s35_returns(fayuca_id,perfume_id,quantity,note,actor_id,idempotency_key)
 VALUES(p_fayuca_id,p_perfume_id,p_quantity,v_note,v_user,p_request_id) RETURNING id INTO v_id;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(p_fayuca_id,p_perfume_id,'fayuca_return',-p_quantity,v_user,v_id::text,v_note);
 RETURN v_id;
END $$;

-- Una sola lectura consistente para la pantalla del distribuidor. Sin claves privadas de perfumes.
-- Sin parámetro: la Fayuca propia (null si no tiene). Con parámetro: la propia, o cualquiera para administración.
CREATE OR REPLACE FUNCTION public.s35_my_fayuca_summary(p_fayuca_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_f public.s35_fayucas%ROWTYPE;
 v_sold bigint;
 v_charged numeric;
 v_paid numeric;
BEGIN
 SELECT p.role::text INTO v_role FROM public.profiles p WHERE p.id=v_user AND p.status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta no autorizada'; END IF;
 SELECT * INTO v_f FROM public.s35_fayucas f
 WHERE CASE WHEN p_fayuca_id IS NULL THEN f.distributor_id=v_user ELSE f.id=p_fayuca_id END;
 IF v_f.id IS NULL AND p_fayuca_id IS NULL THEN RETURN NULL; END IF;
 IF v_f.id IS NULL OR (v_f.distributor_id<>v_user AND v_role<>'admin') THEN
  RAISE EXCEPTION 'Fayuca no autorizada';
 END IF;
 SELECT coalesce(sum(s.quantity),0),coalesce(sum(s.quantity*s.unit_cost_mxn),0) INTO v_sold,v_charged
 FROM public.s35_sales s WHERE s.fayuca_id=v_f.id
  AND NOT EXISTS(SELECT 1 FROM public.s35_sale_reversals x WHERE x.sale_id=s.id);
 SELECT coalesce(sum(y.amount_mxn),0) INTO v_paid FROM public.s35_payments y WHERE y.fayuca_id=v_f.id;
 RETURN pg_catalog.jsonb_build_object(
  'id',v_f.id,'name',v_f.display_name,'mode',v_f.ownership_mode,'enabled',v_f.enabled,'capacity',v_f.capacity,
  'sold',v_sold,'charged',v_charged,'paid',v_paid,'debt',v_charged-v_paid,
  'stock',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('perfume_id',p.id,'name',p.name,
    'designer',p.designer,'available',i.on_hand-i.reserved) ORDER BY p.name,p.id)
   FROM public.s35_inventory i JOIN public.perfumes p ON p.id=i.perfume_id
   WHERE i.fayuca_id=v_f.id AND i.on_hand>0),'[]'::jsonb),
  'reservations',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',r.id,'name',p.name,
    'designer',p.designer,'pending',r.quantity-r.fulfilled_quantity,'created_at',r.created_at) ORDER BY r.created_at,r.id)
   FROM public.s35_reservations r JOIN public.perfumes p ON p.id=r.perfume_id
   WHERE r.fayuca_id=v_f.id AND r.status='active'),'[]'::jsonb),
  'central',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('perfume_id',p.id,'name',p.name,
    'designer',p.designer,'available',i.on_hand-i.reserved) ORDER BY p.name,p.id)
   FROM public.s35_inventory i JOIN public.perfumes p ON p.id=i.perfume_id
   WHERE i.fayuca_id IS NULL AND i.on_hand>i.reserved),'[]'::jsonb),
  'recent',coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) ORDER BY x.created_at DESC) FROM (
    SELECT m.kind,p.name,m.quantity,s.quantity*s.unit_cost_mxn AS amount,m.created_at
    FROM public.s35_movements m JOIN public.perfumes p ON p.id=m.perfume_id
    LEFT JOIN public.s35_sales s ON m.kind IN ('fayuca_sale','sale_reversal') AND s.id::text=m.external_ref
    WHERE m.fayuca_id=v_f.id AND m.kind NOT IN ('reservation','reservation_release')
    UNION ALL
    SELECT 'payment',NULL,NULL,y.amount_mxn,y.created_at FROM public.s35_payments y WHERE y.fayuca_id=v_f.id
    ORDER BY 5 DESC LIMIT 20) x),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_return_stock(uuid,uuid,integer,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_my_fayuca_summary(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_return_stock(uuid,uuid,integer,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_my_fayuca_summary(uuid) TO authenticated;
COMMIT;
