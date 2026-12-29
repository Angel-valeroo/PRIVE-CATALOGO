-- PRIVÉ S35 · Esquema inicial aislado. NO ejecutar automáticamente en producción.
-- Aplicar solo después de respaldo, revisión, pruebas y aprobación de despliegue.
-- Sin semillas ni datos de demostración. No modifica pedidos existentes.
BEGIN;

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

COMMIT;
