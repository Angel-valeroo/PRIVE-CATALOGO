-- PRIVÉ S35 | Validación defensiva de muestras dependientes (borrador aislado)
-- No altera la regla de pedidos normales del catálogo.
-- Para líneas S35: 0 o 1 muestra del mismo aroma y siempre con perfume padre.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_assert_sample_rule()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_line public.s35_order_lines%ROWTYPE;
 v_qty integer;
 v_samples integer;
BEGIN
 IF TG_TABLE_NAME='s35_order_lines' THEN
   SELECT quantity,sample_quantity INTO v_qty,v_samples
   FROM public.order_items WHERE id=NEW.order_item_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Línea de pedido inexistente'; END IF;
 ELSE
   SELECT * INTO v_line FROM public.s35_order_lines WHERE order_item_id=NEW.id;
   IF NOT FOUND THEN RETURN NEW; END IF;
   v_qty:=NEW.quantity;
   v_samples:=NEW.sample_quantity;
 END IF;
 IF v_qty IS NULL OR v_qty<1 OR v_samples IS NULL
    OR v_samples NOT BETWEEN 0 AND 1 THEN
    RAISE EXCEPTION 'S35: la muestra exige perfume padre y máximo 1 muestra por aroma';
 END IF;
 RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS s35_line_samples_guard ON public.s35_order_lines;
CREATE TRIGGER s35_line_samples_guard BEFORE INSERT OR UPDATE
ON public.s35_order_lines FOR EACH ROW
EXECUTE FUNCTION public.s35_assert_sample_rule();

DROP TRIGGER IF EXISTS s35_item_samples_guard ON public.order_items;
CREATE TRIGGER s35_item_samples_guard BEFORE UPDATE OF quantity,sample_quantity
ON public.order_items FOR EACH ROW
EXECUTE FUNCTION public.s35_assert_sample_rule();

REVOKE ALL ON FUNCTION public.s35_assert_sample_rule() FROM PUBLIC,anon,authenticated;
COMMIT;
