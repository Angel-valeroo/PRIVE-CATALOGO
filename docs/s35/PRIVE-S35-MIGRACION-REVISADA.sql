-- PRIVÉ S35 · migración para revisar. NO ejecutada en Supabase; requiere autorización explícita.
-- Generada por tools/build-s35-migration.sh: edita los borradores docs/s35/fayucas-*-draft.sql, no este archivo.
-- Una sola transacción: si algo falla, no queda nada aplicado. Reversión: PRIVE-S35-ROLLBACK.sql
BEGIN;
SET LOCAL lock_timeout='5s';

-- ===== fayucas-schema-draft.sql =====
-- PRIVÉ S35 · Esquema inicial aislado. NO ejecutar automáticamente en producción.
-- Aplicar solo después de respaldo, revisión, pruebas y aprobación de despliegue.
-- Sin semillas ni datos de demostración. No modifica pedidos existentes.

CREATE TABLE public.s35_fayucas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 distributor_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
 display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 2 AND 100),
 ownership_mode text NOT NULL CHECK (ownership_mode IN ('consignment','owned')),
 enabled boolean NOT NULL DEFAULT false,
 capacity integer CHECK (capacity IS NULL OR capacity > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.s35_inventory (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 on_hand integer NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
 reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= on_hand),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT s35_inventory_unique_slot UNIQUE NULLS NOT DISTINCT (fayuca_id, perfume_id)
);
-- fayuca_id NULL: inventario central PRIVÉ. Los inventarios de Fayucas son separados.

CREATE TABLE public.s35_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK (kind IN ('central_receipt','central_adjustment','fayuca_receipt','fayuca_sale','sale_reversal','fayuca_return','inventory_correction','reservation','reservation_release','receipt_reversal')),
 quantity integer NOT NULL CHECK (quantity <> 0),
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 external_ref text,
 description text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (kind, external_ref)
);

CREATE TABLE public.s35_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK (quantity > 0),
 fulfilled_quantity integer NOT NULL DEFAULT 0 CHECK (fulfilled_quantity >= 0 AND fulfilled_quantity <= quantity),
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','fulfilled','released')),
 requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 order_item_id uuid REFERENCES public.order_items(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz
);
-- Una partida puede consumir varios apartados del mismo aroma.
CREATE INDEX s35_reservations_order_item_idx ON public.s35_reservations(order_item_id);

CREATE TABLE public.s35_order_lines (
 order_item_id uuid PRIMARY KEY REFERENCES public.order_items(id) ON DELETE CASCADE,
 fayuca_id uuid REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 destination text NOT NULL CHECK (destination IN ('regular','fayuca_restock','fayuca_extra')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((destination = 'regular' AND fayuca_id IS NULL) OR (destination <> 'regular' AND fayuca_id IS NOT NULL))
);
-- Las muestras permanecen en order_items.sample_quantity y NO son existencias.
-- Reglas padre/muestra y confirmación mixta requieren RPC transaccional de pedidos.

CREATE TABLE public.s35_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 order_item_id uuid REFERENCES public.order_items(id) ON DELETE RESTRICT,
 delivery_item_id uuid REFERENCES public.delivery_items(id) ON DELETE SET NULL,
 reservation_id uuid REFERENCES public.s35_reservations(id) ON DELETE RESTRICT,
 delivery_source_key text NOT NULL,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK (quantity > 0),
 unit_cost_mxn numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost_mxn IN (0,200)),
 payment_reference text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 -- Consignación: sin cobro al recibir. Propio: $200 por pieza ya liquidados.
 CONSTRAINT s35_receipt_payment CHECK ((unit_cost_mxn=0 AND payment_reference IS NULL)
  OR (unit_cost_mxn=200 AND payment_reference IS NOT NULL AND length(btrim(payment_reference))>0))
);

-- Reversión completa y auditable de una recepción. Nunca se borra el asiento original.
CREATE TABLE public.s35_receipt_reversals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 receipt_id uuid NOT NULL UNIQUE REFERENCES public.s35_receipts(id) ON DELETE RESTRICT,
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK(quantity > 0),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 8 AND 500),
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX s35_reversals_fayuca_idx ON public.s35_receipt_reversals(fayuca_id,created_at DESC);

CREATE TABLE public.s35_sales (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK (quantity > 0),
 unit_cost_mxn numeric(12,2) NOT NULL CHECK (unit_cost_mxn >= 0),
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.s35_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 amount_mxn numeric(12,2) NOT NULL CHECK (amount_mxn > 0),
 reference text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);

-- Cada entrega S35 es un asiento definitivo. Su clave permanece aunque
-- el módulo de entregas archive y borre sus registros logísticos.
CREATE INDEX s35_receipts_source_idx ON public.s35_receipts(delivery_source_key, fayuca_id);
CREATE INDEX s35_receipts_order_item_idx ON public.s35_receipts(order_item_id);
CREATE TABLE public.s35_transfer_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL UNIQUE,
 lines jsonb NOT NULL CHECK (jsonb_typeof(lines)='array' AND jsonb_array_length(lines)>0),
 paid_reference text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.s35_transfers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 batch_id uuid NOT NULL REFERENCES public.s35_transfer_batches(id) ON DELETE RESTRICT,
 fayuca_id uuid NOT NULL REFERENCES public.s35_fayucas(id) ON DELETE RESTRICT,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK(quantity > 0),
 ownership_mode text NOT NULL CHECK(ownership_mode IN ('consignment','owned')),
 unit_cost_mxn numeric(12,2) NOT NULL CHECK (unit_cost_mxn IN (0,200)),
 payment_reference text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (batch_id,perfume_id),
 CHECK ((ownership_mode='owned' AND unit_cost_mxn=200 AND payment_reference IS NOT NULL AND length(btrim(payment_reference))>0)
 OR (ownership_mode='consignment' AND unit_cost_mxn=0 AND payment_reference IS NULL))
);
CREATE INDEX s35_transfers_fayuca_idx ON public.s35_transfers(fayuca_id,created_at DESC);

-- Captura de existencias centrales: entrada de piezas o conteo físico, con autor y saldo.
CREATE TABLE public.s35_central_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL UNIQUE,
 perfume_id uuid NOT NULL REFERENCES public.perfumes(id) ON DELETE RESTRICT,
 mode text NOT NULL CHECK (mode IN ('receipt','count')),
 quantity integer NOT NULL CHECK (quantity >= 0),
 previous_on_hand integer NOT NULL CHECK (previous_on_hand >= 0),
 new_on_hand integer NOT NULL CHECK (new_on_hand >= 0),
 note text,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX s35_central_entries_perfume_idx ON public.s35_central_entries(perfume_id,created_at DESC);

CREATE INDEX s35_inventory_fayuca_idx ON public.s35_inventory(fayuca_id);
CREATE INDEX s35_movements_fayuca_created_idx ON public.s35_movements(fayuca_id, created_at DESC);
CREATE INDEX s35_reservations_status_idx ON public.s35_reservations(status, fayuca_id);
CREATE INDEX s35_sales_fayuca_created_idx ON public.s35_sales(fayuca_id, created_at DESC);
CREATE INDEX s35_payments_fayuca_created_idx ON public.s35_payments(fayuca_id, created_at DESC);

ALTER TABLE public.s35_fayucas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_receipt_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_transfer_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.s35_central_entries ENABLE ROW LEVEL SECURITY;

-- Sin SELECT a inventarios ajenos. No conceder escrituras directas.
REVOKE ALL ON public.s35_fayucas, public.s35_inventory, public.s35_movements,
 public.s35_reservations, public.s35_order_lines, public.s35_receipts, public.s35_receipt_reversals,
 public.s35_sales, public.s35_payments, public.s35_transfers, public.s35_transfer_batches, public.s35_central_entries FROM anon, authenticated;
GRANT SELECT ON public.s35_fayucas, public.s35_inventory, public.s35_movements,
 public.s35_reservations, public.s35_order_lines, public.s35_receipts, public.s35_receipt_reversals,
 public.s35_sales, public.s35_payments, public.s35_transfers, public.s35_transfer_batches, public.s35_central_entries TO authenticated;

-- Permisos: admin activo puede visualizar; dueño solo su Fayuca.
CREATE POLICY s35_fayucas_select ON public.s35_fayucas FOR SELECT TO authenticated
 USING ((distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_inventory_select ON public.s35_inventory FOR SELECT TO authenticated
 USING (
  -- Existencias centrales visibles a TODOS los distribuidores autenticados activos.
  (fayuca_id IS NULL AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
  OR EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active')
 );

CREATE POLICY s35_movements_select ON public.s35_movements FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_reservations_select ON public.s35_reservations FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_order_lines_select ON public.s35_order_lines FOR SELECT TO authenticated
 USING (
 EXISTS (SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
   WHERE oi.id = order_item_id AND o.user_id = (SELECT auth.uid()))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active')
 );

CREATE POLICY s35_receipts_select ON public.s35_receipts FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_reversals_select ON public.s35_receipt_reversals FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f
 JOIN public.profiles p ON p.id=(SELECT auth.uid()) AND p.status='active'
 WHERE f.id=fayuca_id AND (f.distributor_id=p.id OR p.role='admin')));

CREATE POLICY s35_sales_select ON public.s35_sales FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_payments_select ON public.s35_payments FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f WHERE f.id = fayuca_id AND f.distributor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.status = 'active'))
 OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.status = 'active'));

CREATE POLICY s35_central_entries_select ON public.s35_central_entries FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.role='admin' AND p.status='active'));

CREATE POLICY s35_transfers_select ON public.s35_transfers FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f JOIN public.profiles p ON p.id=(SELECT auth.uid()) AND p.status='active' WHERE f.id=fayuca_id AND (f.distributor_id=p.id OR p.role='admin')));

CREATE POLICY s35_transfer_batches_select ON public.s35_transfer_batches FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.s35_fayucas f JOIN public.profiles p ON p.id=(SELECT auth.uid()) AND p.status='active' WHERE f.id=fayuca_id AND (f.distributor_id=p.id OR p.role='admin')));


-- ===== fayucas-rpc-draft.sql =====
-- PRIVÉ S35: borrador transaccional (aplicar DESPUÉS de fayucas-schema-draft.sql).
-- No activa Fayucas por sí solo. Autorización verificada en DB, no en interfaz.

CREATE OR REPLACE FUNCTION public.s35_register_sale(
 p_fayuca_id uuid, p_perfume_id uuid, p_quantity integer, p_request_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid := auth.uid();
 v_role text;
 v_owner uuid;
 v_mode text;
 v_enabled boolean;
 v_sale uuid;
 v_stock public.s35_inventory%ROWTYPE;
BEGIN
 IF v_user IS NULL OR p_quantity IS NULL OR p_quantity < 1 OR p_request_id IS NULL THEN
   RAISE EXCEPTION 'Solicitud inválida';
 END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS NULL THEN RAISE EXCEPTION 'Cuenta no autorizada'; END IF;
 -- Serializa ventas y pagos por Fayuca.
 SELECT distributor_id, ownership_mode, enabled INTO v_owner, v_mode, v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled OR (v_user <> v_owner AND v_role <> 'admin') THEN
   RAISE EXCEPTION 'Fayuca no autorizada';
 END IF;
 SELECT id INTO v_sale FROM public.s35_sales WHERE idempotency_key=p_request_id;
 IF FOUND THEN
   IF NOT EXISTS(SELECT 1 FROM public.s35_sales
    WHERE id=v_sale AND fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id AND quantity=p_quantity) THEN
     RAISE EXCEPTION 'La clave de operación ya fue utilizada para otra venta';
   END IF;
   RETURN v_sale;
 END IF;
 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id=p_fayuca_id AND perfume_id=p_perfume_id FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand - v_stock.reserved < p_quantity THEN
   RAISE EXCEPTION 'Existencias insuficientes';
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand-p_quantity, updated_at=now() WHERE id=v_stock.id;
 INSERT INTO public.s35_sales(fayuca_id,perfume_id,quantity,unit_cost_mxn,actor_id,idempotency_key)
 VALUES(p_fayuca_id,p_perfume_id,p_quantity,
   CASE WHEN v_mode='consignment' THEN 250 ELSE 0 END,v_user,p_request_id) RETURNING id INTO v_sale;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref)
 VALUES(p_fayuca_id,p_perfume_id,'fayuca_sale',-p_quantity,v_user,v_sale::text);
 RETURN v_sale;
END $$;

CREATE OR REPLACE FUNCTION public.s35_register_payment(
 p_fayuca_id uuid, p_amount_mxn numeric, p_request_id uuid, p_reference text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_role text;
 v_mode text;
 v_payment uuid;
 v_debt numeric;
BEGIN
 IF v_user IS NULL OR p_amount_mxn IS NULL OR p_amount_mxn <= 0 OR p_request_id IS NULL THEN
  RAISE EXCEPTION 'Solicitud inválida';
 END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=v_user AND status='active';
 IF v_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Solo administración registra abonos'; END IF;
 SELECT ownership_mode INTO v_mode
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 -- Una Fayuca suspendida deja de operar, pero su adeudo se puede seguir cobrando.
 IF NOT FOUND OR v_mode <> 'consignment' THEN
  RAISE EXCEPTION 'Fayuca sin consignación';
 END IF;
 SELECT id INTO v_payment FROM public.s35_payments WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM public.s35_payments
    WHERE id=v_payment AND fayuca_id=p_fayuca_id AND amount_mxn=p_amount_mxn) THEN
   RAISE EXCEPTION 'La clave de operación ya fue utilizada para otro abono';
  END IF;
  RETURN v_payment;
 END IF;
 SELECT COALESCE((SELECT SUM(s.quantity*s.unit_cost_mxn) FROM public.s35_sales s WHERE s.fayuca_id=p_fayuca_id
       AND NOT EXISTS(SELECT 1 FROM public.s35_sale_reversals x WHERE x.sale_id=s.id)),0)
     - COALESCE((SELECT SUM(amount_mxn) FROM public.s35_payments WHERE fayuca_id=p_fayuca_id),0)
 INTO v_debt;
 IF p_amount_mxn > v_debt THEN RAISE EXCEPTION 'El abono excede el saldo pendiente'; END IF;
 INSERT INTO public.s35_payments(fayuca_id,amount_mxn,reference,actor_id,idempotency_key)
 VALUES(p_fayuca_id,p_amount_mxn, NULLIF(btrim(p_reference),''),v_user,p_request_id) RETURNING id INTO v_payment;
 RETURN v_payment;
END $$;

REVOKE ALL ON FUNCTION public.s35_register_sale(uuid,uuid,integer,uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.s35_register_payment(uuid,numeric,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.s35_register_sale(uuid,uuid,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_register_payment(uuid,numeric,uuid,text) TO authenticated;

-- ===== fayucas-transfers-draft.sql =====
-- PRIVÉ S35 · transferencia de inventario central a Fayuca (BORRADOR).
-- No ejecutar en producción sin migración ensayada y stock central conciliado.
-- El administrador confirma que las piezas propias ya fueron liquidadas.
CREATE OR REPLACE FUNCTION public.s35_admin_transfer_stock(
 p_fayuca_id uuid, p_lines jsonb, p_request_id uuid, p_paid_reference text DEFAULT NULL
) RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_owner uuid;
 v_mode text;
 v_enabled boolean;
 v_item record;
 v_line jsonb;
 v_ids uuid[]:=array[]::uuid[];
 v_id uuid;
 v_total integer:=0;
 v_prior integer;
 v_stock public.s35_inventory%ROWTYPE;
 v_batch uuid;
 v_old record;
 v_old_lines jsonb;
 v_paid text:=NULLIF(btrim(p_paid_reference),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_fayuca_id IS NULL OR p_request_id IS NULL OR jsonb_typeof(p_lines)<>'array'
   OR jsonb_array_length(p_lines)<1 OR jsonb_array_length(p_lines)>150 THEN
  RAISE EXCEPTION 'Transferencia inválida';
 END IF;
 SELECT distributor_id,ownership_mode,enabled INTO v_owner,v_mode,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN RAISE EXCEPTION 'Fayuca no activa'; END IF;

 -- La Fayuca queda bloqueada; solicitudes iguales no pueden entrelazarse.
 -- El lote completo se valida y persiste de forma atómica.
 SELECT b.id,b.lines,b.paid_reference,b.fayuca_id INTO v_old
 FROM public.s35_transfer_batches b WHERE b.request_id=p_request_id;
 IF FOUND THEN
  IF v_old.fayuca_id IS DISTINCT FROM p_fayuca_id
    OR v_old.lines IS DISTINCT FROM p_lines
    OR v_old.paid_reference IS DISTINCT FROM v_paid THEN
   RAISE EXCEPTION 'La clave de operación pertenece a otra transferencia';
  END IF;
  SELECT COALESCE(array_agg(t.id ORDER BY t.perfume_id),array[]::uuid[]) INTO v_ids
  FROM public.s35_transfers t WHERE t.batch_id=v_old.id;
  RETURN v_ids;
 END IF;

 -- Validación completa, sin tablas temporales compartidas.
 IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_lines) e
  WHERE pg_catalog.jsonb_typeof(e.value)<>'object'
    OR coalesce(e.value->>'perfume_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR coalesce(e.value->>'quantity','') !~ '^[0-9]{1,3}$'
    OR (e.value->>'quantity')::integer NOT BETWEEN 1 AND 999) THEN
  RAISE EXCEPTION 'Perfume o cantidad inválidos';
 END IF;
 IF (SELECT count(DISTINCT (e.value->>'perfume_id')::uuid)
     FROM pg_catalog.jsonb_array_elements(p_lines) e) <> pg_catalog.jsonb_array_length(p_lines) THEN
  RAISE EXCEPTION 'Perfumes repetidos dentro de la transferencia';
 END IF;
 SELECT sum((e.value->>'quantity')::integer)::integer INTO v_total
 FROM pg_catalog.jsonb_array_elements(p_lines) e;
 IF v_mode='owned' THEN
  IF v_paid IS NULL THEN RAISE EXCEPTION 'Confirma referencia del pago liquidado'; END IF;
  SELECT (SELECT count(*) FROM public.s35_transfer_batches WHERE fayuca_id=p_fayuca_id)
   +(SELECT count(*) FROM public.s35_receipts WHERE fayuca_id=p_fayuca_id) INTO v_prior;
  IF v_prior=0 AND v_total<30 THEN
   RAISE EXCEPTION 'La primera caja de inventario propio requiere al menos 30 perfumes';
  END IF;
 END IF;

 INSERT INTO public.s35_transfer_batches(fayuca_id,request_id,lines,paid_reference,actor_id)
 VALUES(p_fayuca_id,p_request_id,p_lines,v_paid,v_user) RETURNING id INTO v_batch;
 FOR v_item IN SELECT (e.value->>'perfume_id')::uuid AS perfume_id,
  (e.value->>'quantity')::integer AS quantity
 FROM pg_catalog.jsonb_array_elements(p_lines) e ORDER BY 1 LOOP
  IF NOT EXISTS (SELECT 1 FROM public.perfumes WHERE id=v_item.perfume_id) THEN
   RAISE EXCEPTION 'Perfume inexistente';
  END IF;
  SELECT * INTO v_stock FROM public.s35_inventory
   WHERE fayuca_id IS NULL AND perfume_id=v_item.perfume_id FOR UPDATE;
  IF NOT FOUND OR v_stock.on_hand-v_stock.reserved < v_item.quantity THEN
   RAISE EXCEPTION 'Stock central insuficiente para %',v_item.perfume_id;
  END IF;
  UPDATE public.s35_inventory SET on_hand=on_hand-v_item.quantity,updated_at=now()
  WHERE id=v_stock.id;
  INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
  VALUES(p_fayuca_id,v_item.perfume_id,v_item.quantity,0)
  ON CONFLICT (fayuca_id,perfume_id)
  DO UPDATE SET on_hand=public.s35_inventory.on_hand+excluded.on_hand,updated_at=now();

  INSERT INTO public.s35_transfers(batch_id,fayuca_id,perfume_id,quantity,ownership_mode,
    unit_cost_mxn,payment_reference,actor_id,idempotency_key)
  VALUES(v_batch,p_fayuca_id,v_item.perfume_id,v_item.quantity,v_mode,
    CASE WHEN v_mode='owned' THEN 200 ELSE 0 END,
    CASE WHEN v_mode='owned' THEN v_paid ELSE NULL END,v_user,
    pg_catalog.gen_random_uuid()) RETURNING id INTO v_id;
  v_ids:=pg_catalog.array_append(v_ids,v_id);
  INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
  VALUES(p_fayuca_id,v_item.perfume_id,'fayuca_receipt',v_item.quantity,
    v_user,v_id::text,'Transferencia de almacén / solicitud '||p_request_id::text);
 END LOOP;
 RETURN v_ids;
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_transfer_stock(uuid,jsonb,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_transfer_stock(uuid,jsonb,uuid,text) TO authenticated;

-- ===== fayucas-reservations-draft.sql =====
-- PRIVÉ S35 · apartado central y liberación, borrador aislado.
-- No se entrega ni mueve stock físico desde estas funciones.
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

-- ===== fayucas-order-destinations-draft.sql =====
-- PRIVÉ S35 · clasificación de partidas del pedido mixto.
-- BORRADOR: solo activar junto al flujo final de confirmación y entregas.
-- No agrega otro pedido, no revela claves privadas y no crea muestras sueltas.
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

-- ===== fayucas-order-atomic-draft.sql =====
-- PRIVÉ S35 · creación/edición ATÓMICA de partidas mixtas.
-- Borrador: requiere s35_set_order_destination y funciones de pedidos existentes.
-- Si falla la clasificación, la partida completa hace ROLLBACK.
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

-- ===== fayucas-sample-guard-draft.sql =====
-- PRIVÉ S35: guardias de muestras y partidas (BORRADOR; staging).
-- Conserva los métodos legacy hasta revisar regresiones: protege partidas con
-- recepciones vigentes; muestras y estado confirmado, solo partidas marcadas para Fayuca.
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

-- ===== fayucas-samples-guard-draft.sql =====
-- PRIVÉ S35 | Validación defensiva de muestras dependientes (borrador aislado)
-- No altera la regla de pedidos normales del catálogo.
-- Para líneas S35: 0 o 1 muestra del mismo aroma y siempre con perfume padre.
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

-- ===== fayucas-delivery-draft.sql =====
-- PRIVÉ S35 · recepción real de entrega con traslado ATÓMICO del stock central.
-- BORRADOR: NO ejecutar en producción hasta integrar eventos de logística y rollback.
-- INTERNA: solo la llama s35_admin_set_delivery_units, que marca la entrega en la misma transacción.
CREATE OR REPLACE FUNCTION public.s35_receive_order_delivery(
 p_fayuca_id uuid, p_delivery_item_id uuid, p_quantity integer,
 p_request_id uuid, p_reservation_id uuid DEFAULT NULL, p_paid_reference text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=auth.uid();
 v_receipt uuid;
 v_owner uuid; v_mode text; v_enabled boolean;
 v_order_item uuid; v_order_owner uuid; v_perfume uuid;
 v_delivery_key text; v_units integer; v_dest text; v_line_fayuca uuid;
 v_already integer;
 v_stock public.s35_inventory%ROWTYPE;
 v_res public.s35_reservations%ROWTYPE;
BEGIN
 PERFORM public.assert_active_admin();
 IF p_request_id IS NULL OR p_delivery_item_id IS NULL OR p_fayuca_id IS NULL
   OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 999 THEN
  RAISE EXCEPTION 'Solicitud de recepción inválida';
 END IF;
 -- Orden de bloqueos: fayuca -> pedido -> entrega -> reserva -> inventario.
 SELECT distributor_id,ownership_mode,enabled INTO v_owner,v_mode,v_enabled
 FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_enabled THEN RAISE EXCEPTION 'Fayuca no activa'; END IF;
 IF v_mode='owned' AND nullif(btrim(p_paid_reference),'') IS NULL THEN
   RAISE EXCEPTION 'Inventario propio: indica la referencia del pago ya liquidado';
 END IF;

 SELECT oi.id INTO v_order_item
 FROM public.delivery_items di JOIN public.order_items oi ON oi.id=di.order_item_id
 WHERE di.id=p_delivery_item_id;
 IF v_order_item IS NULL THEN RAISE EXCEPTION 'Entrega inexistente'; END IF;
 PERFORM 1 FROM public.order_items oi WHERE oi.id=v_order_item FOR UPDATE;

 SELECT di.assignment_key, di.delivered_units, oi.perfume_id,
   o.user_id, ol.destination, ol.fayuca_id
 INTO v_delivery_key,v_units,v_perfume,v_order_owner,v_dest,v_line_fayuca
 FROM public.delivery_items di
 JOIN public.order_items oi ON oi.id=di.order_item_id
 JOIN public.orders o ON o.id=oi.order_id
 JOIN public.s35_order_lines ol ON ol.order_item_id=oi.id
 WHERE di.id=p_delivery_item_id AND o.status='confirmed'
 FOR UPDATE OF di;

 IF NOT FOUND OR v_order_owner IS DISTINCT FROM v_owner
   OR v_line_fayuca IS DISTINCT FROM p_fayuca_id
   OR v_dest NOT IN ('fayuca_restock','fayuca_extra')
   OR v_delivery_key IS DISTINCT FROM (v_order_item::text || ':perfume')
   OR v_units IS NULL OR v_units<1 THEN
   RAISE EXCEPTION 'Entrega incompatible con la Fayuca y el pedido confirmado';
 END IF;

 SELECT id INTO v_receipt FROM public.s35_receipts WHERE idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM public.s35_receipts
   WHERE id=v_receipt AND fayuca_id=p_fayuca_id AND order_item_id=v_order_item
     AND delivery_source_key=v_delivery_key AND quantity=p_quantity
     AND delivery_item_id=p_delivery_item_id
     AND reservation_id IS NOT DISTINCT FROM p_reservation_id) THEN
   RAISE EXCEPTION 'Idempotencia: operación diferente con la misma clave';
  END IF;
  IF EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=v_receipt) THEN
   RAISE EXCEPTION 'Recepción revertida: utiliza una clave de operación nueva para volver a recibir';
  END IF;
  RETURN v_receipt;
 END IF;

 -- Solo recepciones vigentes: una revertida permite volver a recibir.
 SELECT coalesce(sum(r.quantity),0)::integer INTO v_already
 FROM public.s35_receipts r WHERE r.fayuca_id=p_fayuca_id
   AND r.delivery_source_key=v_delivery_key
   AND NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id);
 IF v_already+p_quantity>v_units THEN
  RAISE EXCEPTION 'Recepción supera las unidades entregadas';
 END IF;

 -- Si existe apartado para esta Fayuca/aroma/partida, consumirlo;
 -- no permitir sustraer stock disponible saltando una reserva previa.
 IF p_reservation_id IS NOT NULL THEN
  SELECT * INTO v_res FROM public.s35_reservations
  WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR v_res.status<>'active'
   OR v_res.fayuca_id<>p_fayuca_id OR v_res.perfume_id<>v_perfume
   OR (v_res.order_item_id IS NOT NULL AND v_res.order_item_id<>v_order_item)
   OR v_res.quantity-v_res.fulfilled_quantity<p_quantity THEN
   RAISE EXCEPTION 'Apartado no coincide o no tiene suficientes unidades';
  END IF;
  UPDATE public.s35_reservations
   SET fulfilled_quantity=fulfilled_quantity+p_quantity,
       status=CASE WHEN fulfilled_quantity+p_quantity=quantity THEN 'fulfilled' ELSE 'active' END,
       order_item_id=coalesce(order_item_id,v_order_item),
       closed_at=CASE WHEN fulfilled_quantity+p_quantity=quantity THEN now() ELSE NULL END
   WHERE id=v_res.id;
 ELSIF EXISTS(SELECT 1 FROM public.s35_reservations
   WHERE fayuca_id=p_fayuca_id AND perfume_id=v_perfume AND status='active'
    AND (order_item_id IS NULL OR order_item_id=v_order_item)) THEN
  RAISE EXCEPTION 'Existe un apartado activo: selecciónalo para esta entrega';
 END IF;

 SELECT * INTO v_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=v_perfume FOR UPDATE;
 IF NOT FOUND OR v_stock.on_hand<p_quantity OR
    (p_reservation_id IS NULL AND v_stock.on_hand-v_stock.reserved<p_quantity)
    OR (p_reservation_id IS NOT NULL AND v_stock.reserved<p_quantity) THEN
  RAISE EXCEPTION 'Stock central insuficiente de %: captura la entrada o el conteo antes de entregar',
   (SELECT p.name FROM public.perfumes p WHERE p.id=v_perfume);
 END IF;
 UPDATE public.s35_inventory SET on_hand=on_hand-p_quantity,
   reserved=reserved-CASE WHEN p_reservation_id IS NULL THEN 0 ELSE p_quantity END,
   updated_at=now() WHERE id=v_stock.id;
 INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
 VALUES(p_fayuca_id,v_perfume,p_quantity,0)
 ON CONFLICT (fayuca_id,perfume_id)
 DO UPDATE SET on_hand=public.s35_inventory.on_hand+EXCLUDED.on_hand,updated_at=now();

 INSERT INTO public.s35_receipts(fayuca_id,order_item_id,delivery_item_id,
  reservation_id,delivery_source_key,perfume_id,quantity,unit_cost_mxn,payment_reference,actor_id,idempotency_key)
 VALUES(p_fayuca_id,v_order_item,p_delivery_item_id,p_reservation_id,v_delivery_key,
  v_perfume,p_quantity,CASE WHEN v_mode='owned' THEN 200 ELSE 0 END,
  CASE WHEN v_mode='owned' THEN btrim(p_paid_reference) END,v_actor,p_request_id)
 RETURNING id INTO v_receipt;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(p_fayuca_id,v_perfume,'fayuca_receipt',p_quantity,v_actor,
   v_receipt::text,'Traslado central → Fayuca por pedido confirmado');
 RETURN v_receipt;
END $$;
REVOKE ALL ON FUNCTION public.s35_receive_order_delivery(uuid,uuid,integer,uuid,uuid,text) FROM PUBLIC,anon,authenticated;

-- ===== fayucas-delivery-guard-draft.sql =====
-- S35 safety gate for legacy delivery reversals (DRAFT, staging only).
-- The legacy admin_set_delivery_units_v28 can delete/adjust delivered rows.
-- Before this guard is deployed, fully test behavior including archival.
CREATE OR REPLACE FUNCTION public.s35_guard_delivery_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_received integer;
  v_archived boolean := false;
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
    AND r.order_item_id=OLD.order_item_id
    AND NOT EXISTS (
      SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id
    );
  IF TG_OP='DELETE' THEN
    -- Archivar no revierte inventario: solo retira seguimiento logístico.
    -- El archivado S35 marca el ciclo primero dentro de LA MISMA transacción.
    SELECT (dc.archived_at IS NOT NULL) INTO v_archived
    FROM public.order_items oi
    JOIN public.orders o ON o.id=oi.order_id
    JOIN public.delivery_cycles dc ON dc.cycle_id=o.cycle_id
    WHERE oi.id=OLD.order_item_id;
    IF coalesce(v_archived,false) THEN RETURN OLD; END IF;
  END IF;
  IF v_received>0 AND TG_OP='UPDATE' AND (NEW.assignment_key IS DISTINCT FROM OLD.assignment_key OR NEW.order_item_id IS DISTINCT FROM OLD.order_item_id) THEN
    RAISE EXCEPTION 'S35: la identidad de una entrega acreditada es inmutable';
  END IF;
  IF v_received>v_new_units THEN
    RAISE EXCEPTION 'S35: entrega acreditada a Fayuca (% unidades). Regresa primero la entrega a pendientes.',v_received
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

-- ===== fayucas-reversal-draft.sql =====
-- PRIVÉ S35: reversión íntegra y auditable de recepciones (BORRADOR).
-- Requiere esquema S35, jamás borrar s35_receipts. No revertir inventario vendido.
CREATE OR REPLACE FUNCTION public.s35_admin_reverse_receipt(
 p_receipt_id uuid, p_request_id uuid, p_reason text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid();
 v_receipt public.s35_receipts%ROWTYPE;
 v_reversal uuid;
 v_fayuca_stock public.s35_inventory%ROWTYPE;
 v_central_stock public.s35_inventory%ROWTYPE;
 v_reservation public.s35_reservations%ROWTYPE;
 v_reason text:=nullif(btrim(p_reason),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_receipt_id IS NULL OR p_request_id IS NULL OR v_reason IS NULL
    OR length(v_reason) NOT BETWEEN 8 AND 500 THEN
  RAISE EXCEPTION 'Indica una recepción, clave de operación y motivo (8 a 500 caracteres)';
 END IF;
 -- Orden de bloqueo: fayuca > recibo > inventarios, igual que recepción.
 PERFORM 1 FROM public.s35_fayucas f
 JOIN public.s35_receipts r ON r.fayuca_id=f.id
 WHERE r.id=p_receipt_id FOR UPDATE OF f;
 IF NOT FOUND THEN RAISE EXCEPTION 'Recepción no encontrada'; END IF;
 SELECT * INTO v_receipt FROM public.s35_receipts WHERE id=p_receipt_id FOR UPDATE;
 SELECT id INTO v_reversal FROM public.s35_receipt_reversals
 WHERE receipt_id=p_receipt_id OR idempotency_key=p_request_id;
 IF FOUND THEN
  IF NOT EXISTS (SELECT 1 FROM public.s35_receipt_reversals
   WHERE id=v_reversal AND receipt_id=p_receipt_id
     AND idempotency_key=p_request_id AND reason=v_reason) THEN
    RAISE EXCEPTION 'Recepción ya revertida o identificador de operación reutilizado';
  END IF;
  RETURN v_reversal;
 END IF;
 -- No hay reversión financiera automática; solo inventario de consignación.
 IF NOT EXISTS (SELECT 1 FROM public.s35_fayucas f
  WHERE f.id=v_receipt.fayuca_id AND f.ownership_mode='consignment') THEN
   RAISE EXCEPTION 'La recepción de inventario propio requiere conciliación financiera';
 END IF;
 -- Para un corte archivado, un ajuste posterior necesita proceso de conciliación aparte.
 IF v_receipt.order_item_id IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id=oi.order_id
  JOIN public.delivery_cycles dc ON dc.cycle_id=o.cycle_id
  WHERE oi.id=v_receipt.order_item_id AND dc.archived_at IS NOT NULL
 ) THEN
  RAISE EXCEPTION 'Corte archivado: requiere proceso de ajuste posterior, no reversión logística';
 END IF;

 IF v_receipt.reservation_id IS NOT NULL THEN
  SELECT * INTO v_reservation FROM public.s35_reservations
  WHERE id=v_receipt.reservation_id FOR UPDATE;
  IF NOT FOUND OR v_reservation.status='released'
   OR v_reservation.fulfilled_quantity<v_receipt.quantity
   OR v_reservation.fayuca_id<>v_receipt.fayuca_id
   OR v_reservation.perfume_id<>v_receipt.perfume_id THEN
   RAISE EXCEPTION 'No puede restaurarse el apartado original';
  END IF;
 END IF;
 SELECT * INTO v_central_stock FROM public.s35_inventory
 WHERE fayuca_id IS NULL AND perfume_id=v_receipt.perfume_id FOR UPDATE;
 SELECT * INTO v_fayuca_stock FROM public.s35_inventory
 WHERE fayuca_id=v_receipt.fayuca_id AND perfume_id=v_receipt.perfume_id FOR UPDATE;
 IF NOT FOUND OR v_fayuca_stock.on_hand-v_fayuca_stock.reserved<v_receipt.quantity THEN
   RAISE EXCEPTION 'La Fayuca no conserva suficientes unidades disponibles; concilia ventas antes de revertir';
 END IF;
 IF v_central_stock.id IS NULL THEN
   RAISE EXCEPTION 'No existe fila de inventario central para este aroma';
 END IF;
 UPDATE public.s35_inventory
 SET on_hand=on_hand-v_receipt.quantity,updated_at=now()
 WHERE id=v_fayuca_stock.id;
 UPDATE public.s35_inventory
 SET on_hand=on_hand+v_receipt.quantity,
     reserved=reserved+CASE WHEN v_receipt.reservation_id IS NULL THEN 0 ELSE v_receipt.quantity END,
     updated_at=now()
 WHERE id=v_central_stock.id;
 IF v_receipt.reservation_id IS NOT NULL THEN
  UPDATE public.s35_reservations
  SET fulfilled_quantity=fulfilled_quantity-v_receipt.quantity,
      status='active',closed_at=NULL
  WHERE id=v_receipt.reservation_id;
 END IF;
 INSERT INTO public.s35_receipt_reversals(
  receipt_id,fayuca_id,perfume_id,quantity,reason,actor_id,idempotency_key
 ) VALUES (
  v_receipt.id,v_receipt.fayuca_id,v_receipt.perfume_id,v_receipt.quantity,
  v_reason,v_user,p_request_id
 ) RETURNING id INTO v_reversal;
 INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
 VALUES(v_receipt.fayuca_id,v_receipt.perfume_id,'receipt_reversal',-v_receipt.quantity,
  v_user,v_reversal::text,v_reason);
 RETURN v_reversal;
END $$;
-- INTERNA: se usa al regresar una entrega a pendientes (s35_admin_set_delivery_units).
REVOKE ALL ON FUNCTION public.s35_admin_reverse_receipt(uuid,uuid,text) FROM PUBLIC,anon,authenticated;

-- ===== fayucas-delivery-sync-draft.sql =====
-- PRIVÉ S35 · "marcar entregado" y el inventario de la Fayuca en UNA transacción (BORRADOR).
-- Envuelve admin_set_delivery_units_v28 sin modificarla. Pedidos habituales y muestras no mueven stock.
-- Renglones de Fayuca de un corte, para que administración los identifique antes de entregar.
CREATE OR REPLACE FUNCTION public.s35_admin_delivery_lines(p_cycle_id uuid)
RETURNS TABLE(order_item_id uuid, fayuca_name text, destination text, ownership_mode text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.assert_active_admin();
 RETURN QUERY SELECT ol.order_item_id,f.display_name,ol.destination,f.ownership_mode
 FROM public.s35_order_lines ol JOIN public.s35_fayucas f ON f.id=ol.fayuca_id
 JOIN public.order_items oi ON oi.id=ol.order_item_id JOIN public.orders o ON o.id=oi.order_id
 WHERE o.cycle_id=p_cycle_id AND o.status='confirmed';
END $$;

CREATE OR REPLACE FUNCTION public.s35_admin_set_delivery_units(
 p_delivery_keys text[],p_order_item_ids uuid[],p_units integer[],p_delivered boolean,
 p_paid_reference text DEFAULT NULL
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_total integer;
 v_line record;
 v_receipt record;
 v_owned integer;
 v_owned_fayuca uuid;
 v_delivery uuid;
 v_left integer;
 v_take integer;
 v_res record;
BEGIN
 PERFORM public.assert_active_admin();
 -- Fayuca primero, igual que ventas y apartados.
 PERFORM 1 FROM public.s35_fayucas f WHERE f.id IN (
  SELECT ol.fayuca_id FROM public.s35_order_lines ol WHERE ol.order_item_id=ANY(p_order_item_ids))
 ORDER BY f.id FOR UPDATE;

 IF p_delivered IS FALSE THEN
  -- Devuelve el inventario antes de quitar la marca; falla si la Fayuca ya lo vendió.
  FOR v_receipt IN SELECT r.id FROM unnest(p_delivery_keys,p_order_item_ids) k(key,item)
   JOIN public.s35_receipts r ON r.order_item_id=k.item AND r.delivery_source_key=k.key
   WHERE NOT EXISTS(SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id)
   ORDER BY r.perfume_id,r.created_at,r.id LOOP
   PERFORM public.s35_admin_reverse_receipt(v_receipt.id,gen_random_uuid(),'Entrega regresada a pendientes');
  END LOOP;
 END IF;

 -- Valida corte, cantidades vigentes y duplicados.
 v_total:=public.admin_set_delivery_units_v28(p_delivery_keys,p_order_item_ids,p_units,p_delivered);
 IF NOT p_delivered THEN RETURN v_total; END IF;

 -- Inventario propio: la primera caja se valida con el total de esta entrega.
 SELECT coalesce(sum(k.units),0)::integer,min(f.id::text)::uuid INTO v_owned,v_owned_fayuca
 FROM unnest(p_delivery_keys,p_order_item_ids,p_units) k(key,item,units)
 JOIN public.s35_order_lines ol ON ol.order_item_id=k.item
 JOIN public.s35_fayucas f ON f.id=ol.fayuca_id AND f.ownership_mode='owned'
 WHERE regexp_replace(k.key,':pending$','')=k.item::text||':perfume';
 IF v_owned>0 THEN
  IF EXISTS(SELECT 1 FROM public.s35_order_lines ol JOIN public.s35_fayucas f ON f.id=ol.fayuca_id
    WHERE ol.order_item_id=ANY(p_order_item_ids) AND f.ownership_mode='owned' AND f.id<>v_owned_fayuca) THEN
   RAISE EXCEPTION 'Entrega por separado cada Fayuca de inventario propio: su pago es distinto';
  END IF;
  IF v_owned<30 AND NOT EXISTS(SELECT 1 FROM public.s35_transfer_batches b WHERE b.fayuca_id=v_owned_fayuca)
   AND NOT EXISTS(SELECT 1 FROM public.s35_receipts r WHERE r.fayuca_id=v_owned_fayuca) THEN
   RAISE EXCEPTION 'La primera caja de inventario propio requiere al menos 30 perfumes';
  END IF;
 END IF;

 FOR v_line IN SELECT k.item,k.units,ol.fayuca_id,oi.perfume_id
  FROM unnest(p_delivery_keys,p_order_item_ids,p_units) k(key,item,units)
  JOIN public.s35_order_lines ol ON ol.order_item_id=k.item AND ol.destination<>'regular'
  JOIN public.order_items oi ON oi.id=k.item
  WHERE regexp_replace(k.key,':pending$','')=k.item::text||':perfume'
  ORDER BY oi.perfume_id,k.item LOOP
  SELECT di.id INTO v_delivery FROM public.delivery_items di WHERE di.assignment_key=v_line.item::text||':perfume';
  v_left:=v_line.units;
  -- Usa primero los apartados de esta partida, luego los libres más antiguos.
  FOR v_res IN SELECT r.id,r.quantity-r.fulfilled_quantity AS pending FROM public.s35_reservations r
   WHERE r.fayuca_id=v_line.fayuca_id AND r.perfume_id=v_line.perfume_id AND r.status='active'
    AND (r.order_item_id IS NULL OR r.order_item_id=v_line.item)
   ORDER BY (r.order_item_id IS NULL),r.created_at,r.id LOOP
   EXIT WHEN v_left=0;
   v_take:=least(v_left,v_res.pending);
   PERFORM public.s35_receive_order_delivery(v_line.fayuca_id,v_delivery,v_take,gen_random_uuid(),v_res.id,p_paid_reference);
   v_left:=v_left-v_take;
  END LOOP;
  IF v_left>0 THEN
   PERFORM public.s35_receive_order_delivery(v_line.fayuca_id,v_delivery,v_left,gen_random_uuid(),NULL,p_paid_reference);
  END IF;
 END LOOP;
 RETURN v_total;
END $$;

-- Invariante al confirmar la transacción: entregado = recibido por la Fayuca.
-- Impide que una pantalla antigua marque la entrega sin mover el inventario.
CREATE OR REPLACE FUNCTION public.s35_check_delivery_received()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_units integer; v_received integer;
BEGIN
 SELECT di.delivered_units INTO v_units FROM public.delivery_items di
 JOIN public.s35_order_lines ol ON ol.order_item_id=di.order_item_id AND ol.destination<>'regular'
 WHERE di.id=NEW.id AND di.assignment_key=di.order_item_id::text||':perfume';
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT coalesce(sum(r.quantity),0)::integer INTO v_received FROM public.s35_receipts r
 WHERE r.order_item_id=NEW.order_item_id
  AND NOT EXISTS(SELECT 1 FROM public.s35_receipt_reversals x WHERE x.receipt_id=r.id);
 IF v_received IS DISTINCT FROM v_units THEN
  RAISE EXCEPTION 'Esta entrega es de una Fayuca y debe mover su inventario. Recarga la página de administración'
   USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS s35_delivery_received ON public.delivery_items;
CREATE CONSTRAINT TRIGGER s35_delivery_received AFTER INSERT OR UPDATE ON public.delivery_items
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.s35_check_delivery_received();

REVOKE ALL ON FUNCTION public.s35_check_delivery_received() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.s35_admin_delivery_lines(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.s35_admin_set_delivery_units(text[],uuid[],integer[],boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_delivery_lines(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.s35_admin_set_delivery_units(text[],uuid[],integer[],boolean,text) TO authenticated;

-- ===== fayucas-archive-draft.sql =====
-- S35: archivado compatible con historial de inventario y guardas logísticas.
-- Solo habilitar en staging una vez ensayada la reversión.
-- No elimina recibos S35; el cambio de archivado y limpieza es transaccional.
CREATE OR REPLACE FUNCTION public.s35_admin_archive_delivery_cycle(p_cycle_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.assert_active_admin();
 IF p_cycle_id IS NULL THEN RAISE EXCEPTION 'Corte no seleccionado'; END IF;
 PERFORM 1 FROM public.delivery_cycles dc
 WHERE dc.cycle_id=p_cycle_id AND dc.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'El corte de entregas no está activo'; END IF;

 -- Igualdad operacional con admin_archive_delivery_cycle_v28:
 -- nunca archivar mientras existan partidas pendientes.
 IF EXISTS(
   SELECT 1 FROM public.admin_delivery_status_v28(p_cycle_id) s
   WHERE NOT s.delivered
 ) THEN
  RAISE EXCEPTION 'Todavía hay perfumes o muestras pendientes';
 END IF;

 -- Marcar archivado ANTES de limpiar seguimiento, en la misma transacción.
 -- El trigger s35_guard_delivery_change autoriza esa limpieza solo para ciclo archivado.
 UPDATE public.delivery_cycles dc
 SET archived_at=now(),archived_by=auth.uid()
 WHERE dc.cycle_id=p_cycle_id;

 DELETE FROM public.delivery_items di
 USING public.order_items oi,public.orders o
 WHERE di.order_item_id=oi.id AND oi.order_id=o.id AND o.cycle_id=p_cycle_id;
END $$;

REVOKE ALL ON FUNCTION public.s35_admin_archive_delivery_cycle(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_archive_delivery_cycle(uuid) TO authenticated;

-- ===== fayucas-admin-draft.sql =====
-- PRIVÉ S35 · alta de Fayucas y captura de stock central (BORRADOR; solo administración).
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

-- ===== fayucas-sale-reversal-draft.sql =====
-- PRIVÉ S35 · anulación de ventas registradas por error (BORRADOR; solo administración).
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

-- ===== fayucas-returns-draft.sql =====
-- PRIVÉ S35 · resumen de "Mi Fayuca" y devolución de piezas no vendidas (BORRADOR).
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

-- ===== S35.6 · stock directo a Fayuca =====
-- No descuenta s35_inventory central, no crea entrega ni pedido. Se registra
-- como entrada externa para que la venta, devolución e historial sigan usando
-- el mismo inventario de la Fayuca sin mezclarlo con el almacén PRIVÉ.
CREATE OR REPLACE FUNCTION public.s35_admin_add_direct_fayuca_stock(
 p_fayuca_id uuid, p_lines jsonb, p_request_id uuid, p_note text DEFAULT NULL
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_user uuid:=auth.uid(); v_f public.s35_fayucas%ROWTYPE; v_line jsonb;
 v_perfume uuid; v_qty integer; v_total integer:=0; v_note text:=nullif(btrim(p_note),'');
BEGIN
 PERFORM public.assert_active_admin();
 IF p_request_id IS NULL OR jsonb_typeof(p_lines)<>'array' OR jsonb_array_length(p_lines)=0
   OR jsonb_array_length(p_lines)>150 OR length(v_note)>500 THEN
  RAISE EXCEPTION 'Captura de stock directo inválida';
 END IF;
 SELECT * INTO v_f FROM public.s35_fayucas WHERE id=p_fayuca_id FOR UPDATE;
 IF NOT FOUND OR NOT v_f.enabled THEN RAISE EXCEPTION 'La Fayuca no está habilitada'; END IF;
 IF EXISTS(SELECT 1 FROM public.s35_movements WHERE kind='fayuca_receipt' AND external_ref=p_request_id::text) THEN
  RETURN (SELECT coalesce(sum(quantity),0) FROM public.s35_movements WHERE kind='fayuca_receipt' AND external_ref=p_request_id::text);
 END IF;
 FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines)
 LOOP
  v_perfume:=(v_line->>'perfume_id')::uuid; v_qty:=(v_line->>'quantity')::integer;
  IF v_qty IS NULL OR v_qty<1 OR v_qty>9999 OR NOT EXISTS(SELECT 1 FROM public.perfumes WHERE id=v_perfume) THEN
   RAISE EXCEPTION 'Perfume o cantidad inválidos';
  END IF;
  INSERT INTO public.s35_inventory(fayuca_id,perfume_id,on_hand,reserved)
   VALUES(p_fayuca_id,v_perfume,v_qty,0)
   ON CONFLICT (fayuca_id,perfume_id) DO UPDATE
   SET on_hand=public.s35_inventory.on_hand+EXCLUDED.on_hand,updated_at=now();
  INSERT INTO public.s35_movements(fayuca_id,perfume_id,kind,quantity,actor_id,external_ref,description)
   VALUES(p_fayuca_id,v_perfume,'fayuca_receipt',v_qty,v_user,p_request_id::text,coalesce(v_note,'Stock directo externo'));
  v_total:=v_total+v_qty;
 END LOOP;
 RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION public.s35_admin_add_direct_fayuca_stock(uuid,jsonb,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.s35_admin_add_direct_fayuca_stock(uuid,jsonb,uuid,text) TO authenticated;
COMMIT;
