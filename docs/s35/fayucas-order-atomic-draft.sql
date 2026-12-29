-- PRIVÉ S35 · creación/edición ATÓMICA de partidas mixtas.
-- Borrador: requiere s35_set_order_destination y funciones de pedidos existentes.
-- Si falla la clasificación, la partida completa hace ROLLBACK.
BEGIN;
CREATE OR REPLACE FUNCTION public.s35_add_order_item_with_destination(
 p_order_id uuid,
 p_perfume_id uuid,
 p_quantity integer,
 p_sample_quantity integer,
 p_customer_note text,
 p_presentation public.unisex_presentation,
 p_destination text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_item uuid;
BEGIN
 IF p_destination IS NULL OR p_destination NOT IN ('regular','fayuca_restock','fayuca_extra') THEN
   RAISE EXCEPTION 'Destino de pedido inválido';
 END IF;
 IF p_destination <> 'regular' AND (p_sample_quantity IS NULL OR p_sample_quantity NOT BETWEEN 0 AND 1) THEN
   RAISE EXCEPTION 'En Fayuca se permite máximo una muestra asociada al perfume';
 END IF;
 v_item:=public.portal_add_order_item(p_order_id,p_perfume_id,p_quantity,
   p_sample_quantity,p_customer_note,p_presentation);
 IF p_destination <> 'regular' THEN
   PERFORM public.s35_set_order_destination(v_item,p_destination);
 END IF;
 RETURN v_item;
END $$;

CREATE OR REPLACE FUNCTION public.s35_update_order_item_with_destination(
 p_item_id uuid,
 p_quantity integer,
 p_sample_quantity integer,
 p_customer_note text,
 p_presentation public.unisex_presentation,
 p_destination text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_destination IS NULL OR p_destination NOT IN ('regular','fayuca_restock','fayuca_extra') THEN
   RAISE EXCEPTION 'Destino de pedido inválido';
 END IF;
 IF p_destination <> 'regular' AND (p_sample_quantity IS NULL OR p_sample_quantity NOT BETWEEN 0 AND 1) THEN
   RAISE EXCEPTION 'En Fayuca se permite máximo una muestra asociada al perfume';
 END IF;
 -- Al pasar a habitual, quitar primero la etiqueta: admite más de una muestra.
 -- Si la actualización falla, el destino también se revierte.
 IF p_destination='regular' THEN
   PERFORM public.s35_set_order_destination(p_item_id,p_destination);
 END IF;
 PERFORM public.portal_update_order_item(p_item_id,p_quantity,p_sample_quantity,
   p_customer_note,p_presentation);
 IF p_destination<>'regular' THEN
   PERFORM public.s35_set_order_destination(p_item_id,p_destination);
 END IF;
END $$;

REVOKE ALL ON FUNCTION public.s35_add_order_item_with_destination(uuid,uuid,integer,integer,text,public.unisex_presentation,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_update_order_item_with_destination(uuid,integer,integer,text,public.unisex_presentation,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_add_order_item_with_destination(uuid,uuid,integer,integer,text,public.unisex_presentation,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_update_order_item_with_destination(uuid,integer,integer,text,public.unisex_presentation,text) TO authenticated;
COMMIT;
