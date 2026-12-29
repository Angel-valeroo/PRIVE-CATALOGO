-- PRIVÉ S35 · reversión de PRIVE-S35-MIGRACION-REVISADA.sql. NO ejecutada en Supabase.
-- Solo retira un módulo sin uso: si ya hay cualquier registro S35, se detiene sin borrar nada.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$
DECLARE t regclass; v_used boolean;
BEGIN
 FOR t IN SELECT c.oid::regclass FROM pg_class c
  WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND c.relname LIKE 's35\_%' LOOP
  EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE',t);
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s)',t) INTO v_used;
  IF v_used THEN RAISE EXCEPTION 'S35: % tiene registros. Exporta y concilia antes de revertir',t; END IF;
 END LOOP;
END $$;
DROP TRIGGER IF EXISTS s35_delivery_received ON public.delivery_items;
DROP TRIGGER IF EXISTS s35_delivery_guard ON public.delivery_items;
DROP TRIGGER IF EXISTS s35_guard_tagged_item ON public.order_items;
DROP TRIGGER IF EXISTS s35_item_samples_guard ON public.order_items;
DROP FUNCTION IF EXISTS
 public.s35_add_order_item_with_destination(uuid,uuid,integer,integer,text,public.unisex_presentation,text),
 public.s35_update_order_item_with_destination(uuid,integer,integer,text,public.unisex_presentation,text),
 public.s35_set_order_destination(uuid,text), public.s35_my_order_destinations(uuid),
 public.s35_register_sale(uuid,uuid,integer,uuid), public.s35_register_payment(uuid,numeric,uuid,text),
 public.s35_admin_transfer_stock(uuid,jsonb,uuid,text), public.s35_reserve_central(uuid,uuid,integer,uuid),
 public.s35_release_central_reservation(uuid), public.s35_receive_order_delivery(uuid,uuid,integer,uuid,uuid,text),
 public.s35_admin_reverse_receipt(uuid,uuid,text), public.s35_admin_archive_delivery_cycle(uuid),
 public.s35_admin_save_fayuca(uuid,text,text,boolean,integer),
 public.s35_admin_record_central_stock(uuid,text,integer,uuid,integer,text),
 public.s35_admin_cancel_sale(uuid,text), public.s35_admin_return_stock(uuid,uuid,integer,uuid,text), public.s35_my_fayuca_summary(uuid),
 public.s35_admin_delivery_lines(uuid), public.s35_check_delivery_received(),
 public.s35_admin_set_delivery_units(text[],uuid[],integer[],boolean,text),
 public.s35_guard_delivery_change(), public.s35_guard_tagged_order_item();
DROP TABLE IF EXISTS public.s35_sale_reversals, public.s35_returns, public.s35_receipt_reversals, public.s35_receipts, public.s35_reservations, public.s35_central_entries,
 public.s35_order_lines, public.s35_transfers, public.s35_transfer_batches, public.s35_sales,
 public.s35_payments, public.s35_movements, public.s35_inventory, public.s35_fayucas;
DROP FUNCTION IF EXISTS public.s35_assert_sample_rule();
COMMIT;
