-- PRIVÉ S35 · anulación de ventas registradas por error (BORRADOR; solo administración).
BEGIN;
-- La venta original nunca se borra: la anulación se guarda aparte, con motivo y responsable.
CREATE TABLE public.s35_sale_reversals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sale_id uuid NOT NULL UNIQUE REFERENCES public.s35_sales(id) ON DELETE RESTRICT,
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK (quantity > 0),
 reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX s35_sale_reversals_fayuca_idx ON public.s35_sale_reversals(fayuca_id,created_at DESC);
ALTER TABLE public.s35_sale_reversals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.s35_sale_reversals FROM anon,authenticated;
GRANT SELECT ON public.s35_sale_reversals TO authenticated;
CREATE POLICY s35_sale_reversals_select ON public.s35_sale_reversals FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f
 JOIN public.profiles p ON p.id=(SELECT auth.uid()) AND p.status='active'
 WHERE f.id=fayuca_id AND (f.distributor_id=p.id OR p.role='admin')));

-- Anula la venta completa: las piezas vuelven a la Fayuca y su cargo deja de contar en el adeudo.
-- Se permite con la Fayuca suspendida. Repetir la solicitud devuelve la misma anulación.
CREATE OR REPLACE FUNCTION public.s35_admin_cancel_sale(p_sale_id uuid,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_sale public.s35_sales%ROWTYPE;
 v_reason text:=btrim(coalesce(p_reason,''));
 v_left numeric;
 v_id uuid;
BEGIN
 PERFORM public.assert_active_admin();
 IF length(v_reason) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Escribe el motivo de la anulación (3 a 500 caracteres)'; END IF;
 SELECT * INTO v_sale FROM public.s35_sales WHERE id=p_sale_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Venta no encontrada'; END IF;
 -- Mismo orden que ventas y abonos: primero la Fayuca.
 PERFORM 1 FROM public.s35_fayucas WHERE id=v_sale.fayuca_id FOR UPDATE;
 SELECT id INTO v_id FROM public.s35_sale_reversals WHERE sale_id=p_sale_id;
 IF FOUND THEN RETURN v_id; END IF;
 SELECT coalesce((SELECT sum(s.quantity*s.unit_cost_mxn) FROM public.s35_sales s WHERE s.fayuca_id=v_sale.fayuca_id
   AND s.id<>p_sale_id AND NOT EXISTS(SELECT 1 FROM public.s35_sale_reversals x WHERE x.sale_id=s.id)),0)
  -coalesce((SELECT sum(y.amount_mxn) FROM public.s35_payments y WHERE y.fayuca_id=v_sale.fayuca_id),0) INTO v_left;
 IF v_left<0 THEN
  RAISE EXCEPTION 'No se puede anular: los abonos ya registrados superarían lo vendido por % pesos. Requiere conciliación',-v_left;
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand+v_sale.quantity,updated_at=now()
 WHERE fayuca_id=v_sale.fayuca_id AND perfume_id=v_sale.perfume_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inventario de la Fayuca no encontrado'; END IF;
 INSERT INTO public.s35_sale_reversals(sale_id,fayuca_id,perfume_id,quantity,reason,actor_id)
 VALUES(p_sale_id,v_sale.fayuca_id,v_sale.perfume_id,v_sale.quantity,v_reason,v_user) RETURNING id INTO v_id;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(v_sale.fayuca_id,v_sale.perfume_id,'sale_reversal',v_sale.quantity,v_user,p_sale_id::text,v_reason);
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_cancel_sale(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_cancel_sale(uuid,text) TO authenticated;
COMMIT;
