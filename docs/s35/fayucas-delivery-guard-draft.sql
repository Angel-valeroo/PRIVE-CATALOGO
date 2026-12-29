-- S35 safety gate for legacy delivery reversals (DRAFT, staging only).
-- The legacy admin_set_delivery_units_v28 can delete/adjust delivered rows.
-- Before this guard is deployed, fully test behavior including archival.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_guard_delivery_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_received integer;
  v_new_units integer;
BEGIN
  IF TG_OP='DELETE' THEN
    v_new_units:=0;
  ELSE
    v_new_units:=COALESCE(NEW.delivered_units,0);
  END IF;
  -- Preserve evidence by comparing to receipts already credited to a Fayuca.
  SELECT COALESCE(SUM(r.quantity),0)::integer INTO v_received
  FROM public.s35_receipts r
  WHERE r.delivery_source_key=OLD.assignment_key
    AND r.order_item_id=OLD.order_item_id;
  IF v_received>0 AND TG_OP='UPDATE' AND (NEW.assignment_key IS DISTINCT FROM OLD.assignment_key OR NEW.order_item_id IS DISTINCT FROM OLD.order_item_id) THEN
    RAISE EXCEPTION 'S35: la identidad de una entrega acreditada es inmutable';
  END IF;
  IF v_received>v_new_units THEN
    RAISE EXCEPTION 'S35: entrega acreditada a Fayuca (% unidades). Reversa primero la recepción desde administración.',v_received
      USING ERRCODE='23514';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS s35_delivery_guard ON public.delivery_items;
CREATE TRIGGER s35_delivery_guard
BEFORE UPDATE OF delivered_units,assignment_key,order_item_id OR DELETE
ON public.delivery_items FOR EACH ROW EXECUTE FUNCTION public.s35_guard_delivery_change();

REVOKE ALL ON FUNCTION public.s35_guard_delivery_change() FROM PUBLIC,anon,authenticated;
COMMIT;
