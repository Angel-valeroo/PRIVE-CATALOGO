-- PRIVÉ S35: guardias de muestras y partidas (BORRADOR; staging).
-- Conserva los métodos legacy hasta revisar regresiones: protege partidas con
-- recepciones vigentes; muestras y estado confirmado, solo partidas marcadas para Fayuca.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_guard_tagged_order_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_destination text;
 v_status text;
 v_received integer;
BEGIN
 -- Reabierto: no dejar el pedido por debajo de lo ya acreditado a la Fayuca.
 -- Aplica aunque la partida no conserve su etiqueta y también a las RPC anteriores.
 SELECT coalesce(sum(r.quantity),0)::integer INTO v_received
 FROM public.s35_receipts r WHERE r.order_item_id=NEW.id
  AND NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id);
 IF v_received>0 AND (NEW.quantity IS NULL OR NEW.quantity<v_received
   OR NEW.perfume_id IS DISTINCT FROM OLD.perfume_id
   OR NEW.order_id IS DISTINCT FROM OLD.order_id) THEN
  RAISE EXCEPTION 'S35: la Fayuca ya recibió % unidades de esta partida. Regresa primero la entrega a pendientes',v_received;
 END IF;
 SELECT ol.destination INTO v_destination
 FROM public.s35_order_lines ol WHERE ol.order_item_id=NEW.id;
 IF v_destination IN ('fayuca_restock','fayuca_extra') THEN
  IF NEW.quantity IS NULL OR NEW.quantity<1
    OR NEW.sample_quantity IS NULL OR NEW.sample_quantity NOT BETWEEN 0 AND 1 THEN
   RAISE EXCEPTION 'Las muestras de Fayuca requieren perfume padre y máximo una muestra por partida';
  END IF;
  SELECT o.status::text INTO v_status FROM public.orders o WHERE o.id=NEW.order_id;
  IF v_status NOT IN ('draft','reopened') AND
   (NEW.quantity IS DISTINCT FROM OLD.quantity OR
    NEW.sample_quantity IS DISTINCT FROM OLD.sample_quantity OR
    NEW.perfume_id IS DISTINCT FROM OLD.perfume_id OR
    NEW.order_id IS DISTINCT FROM OLD.order_id) THEN
    RAISE EXCEPTION 'No se puede modificar una partida Fayuca confirmada';
  END IF;
 END IF;
 RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS s35_guard_tagged_item ON public.order_items;
CREATE TRIGGER s35_guard_tagged_item
BEFORE UPDATE OF quantity,sample_quantity,perfume_id,order_id ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.s35_guard_tagged_order_item();

-- Eliminar un perfume elimina la vinculación de Fayuca por su FK ON DELETE CASCADE;
-- las muestras se almacenan en order_items.sample_quantity, no como renglón independiente.
REVOKE ALL ON FUNCTION public.s35_guard_tagged_order_item() FROM PUBLIC,anon,authenticated;
COMMIT;
