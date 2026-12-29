-- Pruebas S35 sobre la base LOCAL desechable. Datos sintéticos. Cada caso usa el rol
-- `authenticated` y auth.uid(), igual que la API de Supabase.
\set ON_ERROR_STOP 1
create schema prueba; grant usage on schema prueba to authenticated,anon;
create table prueba.ids(k text primary key, v uuid not null); grant select,insert on prueba.ids to authenticated;
grant select on prueba.ids to anon;
create function prueba.id(p text) returns uuid language sql stable as $$ select v from prueba.ids where k=p $$;
create function prueba.soy(p text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub',coalesce(prueba.id(p)::text,''),false); end $$;
create function prueba.igual(nombre text, real_ text, esperado text) returns void language plpgsql as $$ begin
 if real_ is distinct from esperado then raise exception 'FALLA %: % (se esperaba %)',nombre,real_,esperado; end if;
 raise notice 'OK %',nombre; end $$;
create function prueba.falla(nombre text, consulta text, patron text) returns void language plpgsql as $$
declare ok boolean:=false; begin
 begin execute consulta; exception when others then
  if sqlerrm !~* patron then raise exception 'FALLA %: error inesperado: %',nombre,sqlerrm; end if; ok:=true; end;
 if not ok then raise exception 'FALLA %: debía rechazarse',nombre; end if;
 raise notice 'OK %',nombre; end $$;
grant execute on all functions in schema prueba to authenticated,anon;

insert into prueba.ids select k,gen_random_uuid() from unnest(array['admin','a','b','sin','perf1','perf2','perf3','corte','fa','fb','fo','own']) k;
insert into auth.users select v from prueba.ids where k in ('admin','a','b','sin','own');
insert into public.profiles(id,full_name,alias,role,status) select v,k,upper(k),case k when 'admin' then 'admin' else 'distributor' end::public.user_role,'active' from prueba.ids where k in ('admin','a','b','sin','own');
insert into public.perfumes(id,name,category) select v,k,case k when 'perf3' then 'Unisex' else 'Caballero' end from prueba.ids where k like 'perf%';
insert into public.perfume_keys(perfume_id,code) values(prueba.id('perf1'),'CP1'),(prueba.id('perf2'),'CP2'),(prueba.id('perf3'),'UP3');
insert into public.order_cycles(id,name,order_day,cutoff_at) values(prueba.id('corte'),'PRUEBA',current_date+5,now()+interval '4 days');
insert into public.s35_fayucas(id,distributor_id,display_name,ownership_mode,enabled) values
 (prueba.id('fa'),prueba.id('a'),'Fayuca A','consignment',true),(prueba.id('fb'),prueba.id('b'),'Fayuca B','consignment',true),(prueba.id('fo'),prueba.id('own'),'Fayuca O','owned',true);
insert into public.s35_inventory(perfume_id,on_hand) values(prueba.id('perf1'),100),(prueba.id('perf2'),50),(prueba.id('perf3'),50);

set role authenticated;
-- Pedido mixto de A: tres renglones, una muestra, un folio.
select prueba.soy('a');
insert into prueba.ids select 'pa',order_id from public.get_or_create_editable_order();
insert into prueba.ids select 'l1',public.portal_add_order_item(prueba.id('pa'),prueba.id('perf1'),2,2,null,null);
insert into prueba.ids select 'l2',public.s35_add_order_item_with_destination(prueba.id('pa'),prueba.id('perf1'),5,1,null,null,'fayuca_restock');
insert into prueba.ids select 'l3',public.s35_add_order_item_with_destination(prueba.id('pa'),prueba.id('perf3'),3,0,null,'dama','fayuca_extra');
select prueba.falla('alta con 2 muestras de Fayuca',format('select public.s35_add_order_item_with_destination(%L,%L,1,2,null,null,''fayuca_extra'')',prueba.id('pa'),prueba.id('perf2')),'una muestra');
select prueba.igual('alta rechazada no deja renglón',(select count(*)::text from public.order_items where order_id=prueba.id('pa')),'3');
select prueba.falla('RPC antigua no sube a 2 muestras',format('select public.portal_update_order_item(%L,5,2,null,null)',prueba.id('l2')),'muestra');
select prueba.falla('renglón con 2 muestras no pasa a Fayuca',format('select public.s35_set_order_destination(%L,''fayuca_extra'')',prueba.id('l1')),'muestra');
select prueba.soy('b');
select prueba.falla('B no etiqueta renglón de A',format('select public.s35_set_order_destination(%L,''regular'')',prueba.id('l2')),'otra cuenta');
select prueba.falla('B no lee destinos de A',format('select * from public.s35_my_order_destinations(%L)',prueba.id('pa')),'no autorizado');
select prueba.igual('B no ve renglones S35 de A',(select count(*)::text from public.s35_order_lines),'0');
select prueba.igual('B solo ve su Fayuca',(select string_agg(display_name,',') from public.s35_fayucas),'Fayuca B');
select prueba.soy('sin');
insert into prueba.ids select 'ps',order_id from public.get_or_create_editable_order();
select prueba.falla('cuenta sin Fayuca no etiqueta',format('select public.s35_add_order_item_with_destination(%L,%L,1,0,null,null,''fayuca_restock'')',prueba.id('ps'),prueba.id('perf1')),'no tiene Fayuca');
select prueba.igual('cuenta sin Fayuca ve stock central',(select count(*)::text from public.s35_inventory),'3');
select prueba.falla('cuenta sin Fayuca no aparta',format('select public.s35_reserve_central(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'no autorizada');
select prueba.falla('sin escritura directa','update public.s35_inventory set on_hand=999','permission denied');
select prueba.soy('a');
insert into prueba.ids select 'corteA',cycle_id from public.confirm_order(prueba.id('pa'));
select prueba.igual('destinos confirmados',(select string_agg(destination,',' order by destination) from public.s35_my_order_destinations(prueba.id('pa'))),'fayuca_extra,fayuca_restock,regular');
select prueba.igual('reporte: un folio y mismas unidades',(select count(*)||'/'||count(distinct r.folio)||'/'||sum(r.quantity)||'/'||sum(r.sample_quantity) from public.get_confirmed_order_report(prueba.id('pa')) r join public.s35_my_order_destinations(prueba.id('pa')) d on d.order_item_id=r.item_id),'3/1/10/3');
select prueba.falla('confirmado no cambia de destino',format('select public.s35_set_order_destination(%L,''regular'')',prueba.id('l2')),'antes de confirmar');

-- Proveedor: el consolidado no cambia por la clasificación.
select prueba.soy('admin');
select prueba.igual('consolidado proveedor',(select sum(total_quantity)||'/'||sum(total_samples) from public.get_supplier_cycle_report(prueba.id('corte'))),'10/3');

-- Apartado, entrega parcial, recepción idempotente.
select prueba.soy('a');
insert into prueba.ids select 'r1',public.s35_reserve_central(prueba.id('fa'),prueba.id('perf1'),5,prueba.id('l2'));
select prueba.igual('apartado repetido es el mismo',public.s35_reserve_central(prueba.id('fa'),prueba.id('perf1'),5,prueba.id('l2'))::text,prueba.id('r1')::text);
select prueba.igual('apartar no baja físico',(select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id=prueba.id('perf1')),'100/5');
select prueba.falla('distribuidor no recibe entregas',format('select public.s35_receive_order_delivery(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('l2')),'administrador');
select prueba.soy('admin');
select public.admin_activate_delivery_cycle(prueba.id('corte'));
select prueba.igual('marcar entregado',public.admin_set_delivery_units_v28(array[prueba.id('l2')||':perfume'],array[prueba.id('l2')],array[5],true)::text,'5');
reset role; insert into prueba.ids select 'e2',id from public.delivery_items where order_item_id=prueba.id('l2'); set role authenticated;
select prueba.falla('exige usar el apartado',format('select public.s35_receive_order_delivery(%L,%L,3,gen_random_uuid())',prueba.id('fa'),prueba.id('e2')),'apartado activo');
insert into prueba.ids select 'k1',gen_random_uuid();
insert into prueba.ids select 'rec1',public.s35_receive_order_delivery(prueba.id('fa'),prueba.id('e2'),3,prueba.id('k1'),prueba.id('r1'));
select prueba.igual('recepción repetida es la misma',public.s35_receive_order_delivery(prueba.id('fa'),prueba.id('e2'),3,prueba.id('k1'),prueba.id('r1'))::text,prueba.id('rec1')::text);
select prueba.igual('traslado parcial central',(select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id=prueba.id('perf1')),'97/2');
select prueba.igual('muestra no entra a existencias',(select on_hand::text from public.s35_inventory where fayuca_id=prueba.id('fa') and perfume_id=prueba.id('perf1')),'3');
select prueba.falla('no recibe más de lo entregado',format('select public.s35_receive_order_delivery(%L,%L,3,gen_random_uuid(),%L)',prueba.id('fa'),prueba.id('e2'),prueba.id('r1')),'supera');
select prueba.falla('no desmarca entrega acreditada',format('select public.admin_set_delivery_units_v28(array[%L],array[%L::uuid],array[5],false)',prueba.id('l2')||':perfume',prueba.id('l2')),'acreditada');

-- Pedido reabierto con unidades ya recibidas.
select public.admin_reopen_order(prueba.id('pa'),'Prueba de reapertura');
select prueba.soy('a');
select prueba.falla('reabierto: no cambia destino ya recibido',format('select public.s35_set_order_destination(%L,''regular'')',prueba.id('l2')),'ya recibida');
select prueba.falla('reabierto: no baja de lo recibido',format('select public.portal_update_order_item(%L,2,0,null,null)',prueba.id('l2')),'ya recibió');
select prueba.falla('reabierto: no cambia aroma por la API',format('update public.order_items set perfume_id=%L where id=%L',prueba.id('perf2'),prueba.id('l2')),'ya recibió');
select prueba.falla('reabierto: no elimina renglón recibido',format('select public.portal_delete_order_item(%L)',prueba.id('l2')),'acreditada|s35_receipts');
select public.s35_update_order_item_with_destination(prueba.id('l3'),4,0,null,'dama','fayuca_restock');
select count(*) from public.confirm_order(prueba.id('pa'));

-- Reversión y nueva recepción.
select prueba.soy('admin');
insert into prueba.ids select 'k2',gen_random_uuid();
insert into prueba.ids select 'rev1',public.s35_admin_reverse_receipt(prueba.id('rec1'),prueba.id('k2'),'Prueba de reversión');
select prueba.igual('reversión repetida es la misma',public.s35_admin_reverse_receipt(prueba.id('rec1'),prueba.id('k2'),'Prueba de reversión')::text,prueba.id('rev1')::text);
select prueba.igual('reversión restaura central y apartado',(select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id=prueba.id('perf1')),'100/5');
insert into prueba.ids select 'rec2',public.s35_receive_order_delivery(prueba.id('fa'),prueba.id('e2'),5,gen_random_uuid(),prueba.id('r1'));
select prueba.igual('tras revertir se recibe completo',(select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id=prueba.id('perf1')),'95/0');
select prueba.soy('a');
select prueba.igual('el dueño consulta sus reversiones',(select count(*)::text from public.s35_receipt_reversals),'1');

-- Ventas y abonos de consignación.
insert into prueba.ids select 'k3',gen_random_uuid();
insert into prueba.ids select 'v1',public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),2,prueba.id('k3'));
select prueba.igual('venta repetida es la misma',public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),2,prueba.id('k3'))::text,prueba.id('v1')::text);
select prueba.igual('deuda de $250 por pieza',(select sum(quantity*unit_cost_mxn)::text from public.s35_sales),'500.00');
select prueba.falla('no vende sin existencias',format('select public.s35_register_sale(%L,%L,4,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'insuficientes');
select prueba.falla('distribuidor no registra abonos',format('select public.s35_register_payment(%L,100,gen_random_uuid())',prueba.id('fa')),'administración');
select prueba.soy('b');
select prueba.falla('B no vende por A',format('select public.s35_register_sale(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'no autorizada');
select prueba.igual('B no ve ventas de A',(select count(*)::text from public.s35_sales),'0');
select prueba.soy('admin');
insert into prueba.ids select 'k4',gen_random_uuid();
select public.s35_register_payment(prueba.id('fa'),200,prueba.id('k4')); select public.s35_register_payment(prueba.id('fa'),200,prueba.id('k4'));
select prueba.igual('abono parcial sin duplicar',(select sum(amount_mxn)::text from public.s35_payments),'200.00');
select prueba.falla('abono no excede saldo',format('select public.s35_register_payment(%L,301,gen_random_uuid())',prueba.id('fa')),'excede');
select prueba.falla('no revierte lo ya vendido',format('select public.s35_admin_reverse_receipt(%L,gen_random_uuid(),''Prueba tras venta'')',prueba.id('rec2')),'suficientes');

-- Inventario propio.
select prueba.falla('propio: primera caja de 29',format('select public.s35_admin_transfer_stock(%L,%L,gen_random_uuid(),''PAGO'')',prueba.id('fo'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',29))),'30');
select prueba.falla('propio: exige pago',format('select public.s35_admin_transfer_stock(%L,%L,gen_random_uuid())',prueba.id('fo'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',30))),'pago');
select count(*) from unnest(public.s35_admin_transfer_stock(prueba.id('fo'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',30)),gen_random_uuid(),'PAGO-1'));
select count(*) from unnest(public.s35_admin_transfer_stock(prueba.id('fo'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',2)),gen_random_uuid(),'PAGO-2'));
select prueba.igual('propio: $200 por pieza y resurtido sin mínimo',(select sum(quantity*unit_cost_mxn)::text from public.s35_transfers),'6400.00');
select prueba.soy('own');
select count(*) from (select public.s35_register_sale(prueba.id('fo'),prueba.id('perf2'),1,gen_random_uuid())) x;
select prueba.igual('propio: vender no genera deuda',(select sum(quantity*unit_cost_mxn)::text from public.s35_sales),'0.00');

-- Archivado: el método anterior se bloquea y el nuevo conserva recepciones.
select prueba.soy('admin');
select prueba.falla('no archiva con pendientes',format('select public.s35_admin_archive_delivery_cycle(%L)',prueba.id('corte')),'pendientes');
select count(*) from public.admin_set_delivery_units_v28(
 (select array_agg(delivery_key order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),
 (select array_agg(order_item_id order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),
 (select array_agg(quantity+sample_quantity order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),true);
select prueba.falla('archivado anterior bloqueado con Fayuca',format('select public.admin_archive_delivery_cycle_v28(%L)',prueba.id('corte')),'acreditada');
select public.s35_admin_archive_delivery_cycle(prueba.id('corte'));
select prueba.igual('archivar conserva recepciones',(select count(*)::text from public.s35_receipts),'2');

reset role; set role anon; select prueba.soy('nadie');
select prueba.falla('anónimo sin lectura','select * from public.s35_inventory','permission denied');
select prueba.falla('anónimo sin funciones',format('select public.s35_register_sale(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'permission denied');
reset role;
select prueba.igual('conciliación de unidades perf1',(select sum(on_hand)::text from public.s35_inventory where perfume_id=prueba.id('perf1')),'98');
