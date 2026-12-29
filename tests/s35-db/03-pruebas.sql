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

insert into prueba.ids select k,gen_random_uuid() from unnest(array['admin','a','b','sin','perf1','perf2','perf3','corte','corte2','own']) k;
insert into auth.users(id) select v from prueba.ids where k in ('admin','a','b','sin','own');
insert into public.profiles(id,full_name,alias,role,status) select v,k,upper(k),case k when 'admin' then 'admin' else 'distributor' end::public.user_role,'active' from prueba.ids where k in ('admin','a','b','sin','own');
insert into public.perfumes(id,name,category) select v,k,case k when 'perf3' then 'Unisex' else 'Caballero' end from prueba.ids where k like 'perf%';
insert into public.perfume_keys(perfume_id,code) values(prueba.id('perf1'),'CP1'),(prueba.id('perf2'),'CP2'),(prueba.id('perf3'),'UP3');
insert into public.order_cycles(id,name,order_day,cutoff_at) values(prueba.id('corte'),'PRUEBA',current_date+5,now()+interval '4 days'),(prueba.id('corte2'),'SIGUIENTE',current_date+12,now()+interval '11 days');
create function prueba.entrega(p_item text,p_sufijo text,p_u integer,p_si boolean,p_pago text default null) returns text language sql as $$
 select public.s35_admin_set_delivery_units(array[prueba.id(p_item)||':perfume'||p_sufijo],array[prueba.id(p_item)],array[p_u],p_si,p_pago)::text $$;
create function prueba.caja(pago text,si boolean default true) returns text language sql as $$
 select public.s35_admin_set_delivery_units(array[prueba.id('o1')||':perfume',prueba.id('o2')||':perfume'],array[prueba.id('o1'),prueba.id('o2')],array[20,10],si,pago)::text $$;
-- volatile: debe ver lo que la misma sentencia acaba de mover.
create function prueba.central(p text) returns text language sql volatile as $$ select on_hand||'/'||reserved from public.s35_inventory where fayuca_id is null and perfume_id=prueba.id(p) $$;
grant execute on all functions in schema prueba to authenticated,anon;

set role authenticated;
-- Alta de Fayucas y captura de stock central.
select prueba.soy('a');
select prueba.falla('distribuidor no da de alta Fayucas',format('select public.s35_admin_save_fayuca(%L,''X1'',''consignment'',true)',prueba.id('a')),'administrador');
select prueba.falla('distribuidor no captura stock',format('select public.s35_admin_record_central_stock(%L,''receipt'',1,gen_random_uuid())',prueba.id('perf1')),'administrador');
select prueba.soy('admin');
insert into prueba.ids values('fa',public.s35_admin_save_fayuca(prueba.id('a'),'Fayuca provisional','owned',false));
select prueba.igual('editar no duplica; modalidad editable sin movimientos',public.s35_admin_save_fayuca(prueba.id('a'),' Fayuca A ','consignment',true,40)::text,prueba.id('fa')::text);
select prueba.igual('datos de la Fayuca',(select display_name||'/'||ownership_mode||'/'||enabled||'/'||capacity from public.s35_fayucas),'Fayuca A/consignment/true/40');
insert into prueba.ids values('fb',public.s35_admin_save_fayuca(prueba.id('b'),'Fayuca B','consignment',true)),('fo',public.s35_admin_save_fayuca(prueba.id('own'),'Fayuca O','owned',true));
select prueba.falla('admin no puede ser Fayuca',format('select public.s35_admin_save_fayuca(%L,''Mía'',''consignment'',true)',prueba.id('admin')),'distribuidor activa');
insert into prueba.ids values('c1',gen_random_uuid()),('c2',gen_random_uuid());
select prueba.igual('entrada de stock',public.s35_admin_record_central_stock(prueba.id('perf1'),'receipt',90,prueba.id('c1'))::text,'90');
select prueba.igual('conteo físico',public.s35_admin_record_central_stock(prueba.id('perf1'),'count',100,prueba.id('c2'),90,'Conteo inicial')::text,'100');
select prueba.igual('entrada repetida no suma dos veces',public.s35_admin_record_central_stock(prueba.id('perf1'),'receipt',90,prueba.id('c1'))||' '||prueba.central('perf1'),'90 100/0');
select prueba.falla('clave de captura reutilizada',format('select public.s35_admin_record_central_stock(%L,''receipt'',5,%L)',prueba.id('perf1'),prueba.id('c1')),'ya fue utilizada');
select prueba.falla('conteo con saldo viejo',format('select public.s35_admin_record_central_stock(%L,''count'',80,gen_random_uuid(),90)',prueba.id('perf1')),'cambió a 100');
select public.s35_admin_record_central_stock(p,'receipt',50,gen_random_uuid()) from unnest(array[prueba.id('perf2'),prueba.id('perf3')]) p;
select prueba.igual('bitácora central cuadra',(select sum(new_on_hand-previous_on_hand)::text from public.s35_central_entries where perfume_id=prueba.id('perf1')),'100');

-- Pedido mixto de A: tres renglones, una muestra, un folio.
select prueba.soy('a');
insert into prueba.ids select 'pa',order_id from public.get_or_create_editable_order();
insert into prueba.ids select 'l1',public.portal_add_order_item(prueba.id('pa'),prueba.id('perf1'),2,2,null,null);
insert into prueba.ids select 'l2',public.s35_add_order_item_with_destination(prueba.id('pa'),prueba.id('perf1'),5,1,null,null,'fayuca_restock');
insert into prueba.ids select 'l3',public.s35_add_order_item_with_destination(prueba.id('pa'),prueba.id('perf3'),3,0,null,'dama','fayuca_extra');
select prueba.falla('alta con destino vacío',format('select public.s35_add_order_item_with_destination(%L,%L,1,0,null,null,null)',prueba.id('pa'),prueba.id('perf2')),'Destino de pedido');
select prueba.falla('edición con destino vacío',format('select public.s35_update_order_item_with_destination(%L,5,1,null,null,null)',prueba.id('l2')),'Destino de pedido');
select prueba.falla('alta con 2 muestras de Fayuca',format('select public.s35_add_order_item_with_destination(%L,%L,1,2,null,null,''fayuca_extra'')',prueba.id('pa'),prueba.id('perf2')),'una muestra');
select prueba.igual('alta rechazada no deja renglón',(select count(*)::text from public.order_items where order_id=prueba.id('pa')),'3');
select prueba.falla('RPC antigua no sube a 2 muestras',format('select public.portal_update_order_item(%L,5,2,null,null)',prueba.id('l2')),'muestra');
select prueba.falla('renglón con 2 muestras no pasa a Fayuca',format('select public.s35_set_order_destination(%L,''fayuca_extra'')',prueba.id('l1')),'muestra');
-- De Fayuca a habitual con varias muestras, y de regreso, en un solo guardado.
select public.s35_update_order_item_with_destination(prueba.id('l2'),5,3,null,null,'regular');
select prueba.igual('pasa a habitual con 3 muestras',(select sample_quantity||'/'||(select count(*) from public.s35_order_lines where order_item_id=prueba.id('l2')) from public.get_portal_order_items(prueba.id('pa')) where item_id=prueba.id('l2')),'3/0');
select public.s35_update_order_item_with_destination(prueba.id('l2'),5,1,null,null,'fayuca_restock');
select prueba.falla('error al pasar a habitual',format('select public.s35_update_order_item_with_destination(%L,-1,1,null,null,''regular'')',prueba.id('l2')),'.');
select prueba.igual('el error conserva etiqueta y cantidad',(select destination from public.s35_order_lines where order_item_id=prueba.id('l2'))||'/'||(select quantity from public.get_portal_order_items(prueba.id('pa')) where item_id=prueba.id('l2')),'fayuca_restock/5');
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
select prueba.falla('distribuidor no marca entregas','select prueba.entrega(''l2'','''',5,true)','administrador');
select prueba.soy('admin');
select public.admin_activate_delivery_cycle(prueba.id('corte'));
select prueba.igual('admin identifica renglones de Fayuca',(select string_agg(fayuca_name||':'||destination,',' order by destination) from public.s35_admin_delivery_lines(prueba.id('corte'))),'Fayuca A:fayuca_extra,Fayuca A:fayuca_restock');
select prueba.falla('conteo no baja de lo apartado',format('select public.s35_admin_record_central_stock(%L,''count'',4,gen_random_uuid(),100)',prueba.id('perf1')),'5 piezas apartadas');
select prueba.falla('recepción interna no expuesta',format('select public.s35_receive_order_delivery(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('l2')),'permission denied');
select prueba.falla('reversión interna no expuesta','select public.s35_admin_reverse_receipt(gen_random_uuid(),gen_random_uuid(),''Motivo de prueba'')','permission denied');
select prueba.falla('pantalla antigua no entrega sin mover stock',format('select public.admin_set_delivery_units_v28(array[%L],array[%L::uuid],array[5],true); set constraints all immediate',prueba.id('l2')||':perfume',prueba.id('l2')),'debe mover su inventario');
set constraints all deferred;
select prueba.igual('marcar entregado',prueba.entrega('l2','',5,true),'5');
select prueba.igual('entrega traslada y consume apartado',prueba.central('perf1')||' '||(select status from public.s35_reservations),'95/0 fulfilled');
select prueba.falla('doble clic no entrega dos veces','select prueba.entrega(''l2'','''',5,true)','cambiaron');
select prueba.igual('muestra no entra a existencias',(select on_hand::text from public.s35_inventory where fayuca_id=prueba.id('fa') and perfume_id=prueba.id('perf1')),'5');
select prueba.igual('renglón habitual entregado',prueba.entrega('l1','',2,true),'2');
select prueba.igual('muestra entregada',public.s35_admin_set_delivery_units(array[prueba.id('l2')||':sample:1'],array[prueba.id('l2')],array[1],true)::text,'1');
select prueba.igual('habitual y muestra no mueven stock',prueba.central('perf1'),'95/0');
select prueba.falla('pantalla antigua no desmarca entrega de Fayuca',format('select public.admin_set_delivery_units_v28(array[%L],array[%L::uuid],array[5],false)',prueba.id('l2')||':perfume',prueba.id('l2')),'acreditada');
select prueba.falla('cancelar exige regresar la entrega',format('select public.admin_cancel_order(%L,''x'')',prueba.id('pa')),'acreditada');

-- Pedido reabierto con unidades ya recibidas.
select public.admin_reopen_order(prueba.id('pa'),'Prueba de reapertura');
select prueba.soy('a');
select prueba.falla('reabierto: no cambia destino ya recibido',format('select public.s35_set_order_destination(%L,''regular'')',prueba.id('l2')),'ya entregada');
select prueba.falla('reabierto: habitual ya entregado no pasa a Fayuca',format('select public.s35_set_order_destination(%L,''fayuca_extra'')',prueba.id('l1')),'ya entregada');
select prueba.falla('reabierto: no baja de lo recibido',format('select public.portal_update_order_item(%L,2,0,null,null)',prueba.id('l2')),'ya recibió');
select prueba.falla('reabierto: no cambia aroma por la API',format('update public.order_items set perfume_id=%L where id=%L',prueba.id('perf2'),prueba.id('l2')),'ya recibió');
select prueba.falla('reabierto: no elimina renglón recibido',format('select public.portal_delete_order_item(%L)',prueba.id('l2')),'acreditada|s35_receipts');
select public.s35_update_order_item_with_destination(prueba.id('l3'),4,0,null,'dama','fayuca_restock');
select public.portal_update_order_item(prueba.id('l2'),7,1,null,null);
select count(*) from public.confirm_order(prueba.id('pa'));

-- Entrega parcial posterior, regreso a pendientes y nueva entrega con varios apartados.
insert into prueba.ids values('r2',public.s35_reserve_central(prueba.id('fa'),prueba.id('perf1'),1,gen_random_uuid()));
select prueba.soy('admin');
select prueba.igual('entrega de unidades agregadas',prueba.entrega('l2',':pending',2,true),'2');
select prueba.igual('agregadas: un apartado y una libre',prueba.central('perf1'),'93/0');
select prueba.igual('regresar a pendientes',prueba.entrega('l2','',7,false),'7');
select prueba.igual('regreso restaura central y apartados',prueba.central('perf1')||' '||(select on_hand::text from public.s35_inventory where fayuca_id=prueba.id('fa') and perfume_id=prueba.id('perf1')),'100/6 0');
select prueba.igual('nueva entrega completa',prueba.entrega('l2','',7,true),'7');
select prueba.igual('usa dos apartados y stock libre',prueba.central('perf1'),'93/0');
select prueba.igual('l3 cambiado a resurtido',(select destination from public.s35_admin_delivery_lines(prueba.id('corte')) where order_item_id=prueba.id('l3')),'fayuca_restock');
select public.s35_admin_record_central_stock(prueba.id('perf3'),'count',3,gen_random_uuid(),50);
select prueba.falla('sin stock central no se marca entregado','select prueba.entrega(''l3'','''',4,true)','insuficiente de perf3');
select prueba.igual('entrega fallida no deja marca',(select count(*)::text from public.admin_get_delivery_items_v28(prueba.id('corte')) where order_item_id=prueba.id('l3') and delivered),'0');
select public.s35_admin_record_central_stock(prueba.id('perf3'),'receipt',47,gen_random_uuid());
select prueba.soy('a');
select prueba.igual('el dueño consulta sus reversiones',(select count(*)::text from public.s35_receipt_reversals),'3');

-- Ventas y abonos de consignación.
insert into prueba.ids select 'k3',gen_random_uuid();
insert into prueba.ids select 'v1',public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),2,prueba.id('k3'));
select prueba.igual('venta repetida es la misma',public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),2,prueba.id('k3'))::text,prueba.id('v1')::text);
select prueba.igual('deuda de $250 por pieza',(select sum(quantity*unit_cost_mxn)::text from public.s35_sales),'500.00');
select prueba.falla('no vende sin existencias',format('select public.s35_register_sale(%L,%L,6,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'insuficientes');
select prueba.falla('distribuidor no registra abonos',format('select public.s35_register_payment(%L,100,gen_random_uuid())',prueba.id('fa')),'administración');
select prueba.soy('b');
select prueba.falla('B no vende por A',format('select public.s35_register_sale(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'no autorizada');
select prueba.igual('B no ve ventas de A',(select count(*)::text from public.s35_sales),'0');
select prueba.soy('admin');
insert into prueba.ids select 'k4',gen_random_uuid();
select public.s35_register_payment(prueba.id('fa'),200,prueba.id('k4')); select public.s35_register_payment(prueba.id('fa'),200,prueba.id('k4'));

-- Resumen "Mi Fayuca" y devolución de piezas no vendidas.
select prueba.igual('admin consulta cualquier resumen',public.s35_my_fayuca_summary(prueba.id('fa'))->>'name','Fayuca A');
select prueba.igual('admin sin Fayuca propia',public.s35_my_fayuca_summary()::text,null);
select prueba.soy('a');
insert into prueba.ids values('r3',public.s35_reserve_central(prueba.id('fa'),prueba.id('perf2'),4,gen_random_uuid()));
select prueba.igual('resumen: cuentas',(select concat_ws('/',j->>'sold',j->>'charged',j->>'paid',j->>'debt') from public.s35_my_fayuca_summary() j),'2/500.00/200.00/300.00');
select prueba.igual('resumen: existencias, apartado y central',(select concat_ws('/',j->'stock'->0->>'available',jsonb_array_length(j->'stock'),j->'reservations'->0->>'pending',(select x->>'available' from jsonb_array_elements(j->'central') x where x->>'name'='perf2')) from public.s35_my_fayuca_summary() j),'5/1/4/46');
select prueba.igual('resumen: venta y abono recientes',(select count(*) filter(where x->>'kind'='fayuca_sale' and (x->>'amount')::numeric=500)||'/'||count(*) filter(where x->>'kind'='payment' and (x->>'amount')::numeric=200) from jsonb_array_elements(public.s35_my_fayuca_summary()->'recent') x),'1/1');
select prueba.igual('resumen sin claves privadas',(public.s35_my_fayuca_summary()::text ~ 'CP1|CP2|UP3')::text,'false');
select public.s35_release_central_reservation(prueba.id('r3'));
select prueba.falla('distribuidor no registra devoluciones',format('select public.s35_admin_return_stock(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'administrador');
select prueba.soy('b');
select prueba.falla('B no consulta el resumen de A',format('select public.s35_my_fayuca_summary(%L)',prueba.id('fa')),'no autorizada');
select prueba.soy('admin');
insert into prueba.ids values('k5',gen_random_uuid());
insert into prueba.ids values('d1',public.s35_admin_return_stock(prueba.id('fa'),prueba.id('perf1'),1,prueba.id('k5'),'Prueba'));
select prueba.igual('devolución repetida es la misma',public.s35_admin_return_stock(prueba.id('fa'),prueba.id('perf1'),1,prueba.id('k5'))::text,prueba.id('d1')::text);
select prueba.igual('devolución vuelve al central y no toca deuda',prueba.central('perf1')||' '||(public.s35_my_fayuca_summary(prueba.id('fa'))->'stock'->0->>'available')||' '||(public.s35_my_fayuca_summary(prueba.id('fa'))->>'debt'),'94/0 4 300.00');
select prueba.falla('clave de devolución reutilizada',format('select public.s35_admin_return_stock(%L,%L,2,%L)',prueba.id('fa'),prueba.id('perf1'),prueba.id('k5')),'ya fue utilizada');
select prueba.falla('no devuelve más de lo que hay',format('select public.s35_admin_return_stock(%L,%L,5,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'suficientes');
select public.s35_admin_save_fayuca(prueba.id('a'),'Fayuca A','consignment',false,40);
select prueba.igual('suspendida: puede devolver',(public.s35_admin_return_stock(prueba.id('fa'),prueba.id('perf1'),1,gen_random_uuid()) is not null)::text,'true');
select prueba.soy('a');
select prueba.igual('suspendida: el dueño sigue viendo su resumen',(select concat_ws('/',j->>'enabled',j->>'debt') from public.s35_my_fayuca_summary() j),'false/300.00');
select prueba.igual('el dueño consulta sus devoluciones',(select count(*)::text from public.s35_returns),'2');
select prueba.soy('b');
select prueba.igual('B no ve devoluciones de A',(select count(*)::text from public.s35_returns),'0');
select prueba.soy('admin');
select public.s35_admin_save_fayuca(prueba.id('a'),'Fayuca A','consignment',true,40);
-- Anular una venta registrada por error: todo queda como estaba antes de la venta.
select prueba.soy('a');
insert into prueba.ids values('v9',public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),1,gen_random_uuid()));
select prueba.igual('venta por error suma adeudo',(select concat_ws('/',j->>'sold',j->>'debt',j->'stock'->0->>'available') from public.s35_my_fayuca_summary() j),'3/550.00/2');
select prueba.falla('distribuidor no anula ventas',format('select public.s35_admin_cancel_sale(%L,''Me equivoqué'')',prueba.id('v9')),'administrador');
select prueba.soy('admin');
select prueba.falla('anular exige motivo',format('select public.s35_admin_cancel_sale(%L,''  '')',prueba.id('v9')),'motivo');
select prueba.falla('anular venta inexistente','select public.s35_admin_cancel_sale(gen_random_uuid(),''Prueba'')','no encontrada');
insert into prueba.ids values('x9',public.s35_admin_cancel_sale(prueba.id('v9'),' Captura doble '));
select prueba.igual('anulación repetida es la misma',public.s35_admin_cancel_sale(prueba.id('v9'),'Otra vez')::text,prueba.id('x9')::text);
select prueba.igual('anular regresa piezas y quita el cargo',(select concat_ws('/',j->>'sold',j->>'debt',j->'stock'->0->>'available') from public.s35_my_fayuca_summary(prueba.id('fa')) j),'2/300.00/3');
select prueba.igual('la venta original se conserva con motivo y responsable',(select s.quantity||'/'||x.reason||'/'||(x.actor_id=prueba.id('admin')) from public.s35_sales s join public.s35_sale_reversals x on x.sale_id=s.id where s.id=prueba.id('v9')),'1/Captura doble/true');
select prueba.falla('el abono respeta la venta anulada',format('select public.s35_register_payment(%L,301,gen_random_uuid())',prueba.id('fa')),'excede');
select prueba.falla('no anula si los abonos superarían lo vendido',format('select public.s35_admin_cancel_sale(%L,''Prueba'')',(select id from public.s35_sales where fayuca_id=prueba.id('fa') and quantity=2)),'conciliación');
select prueba.soy('a');
select prueba.igual('el dueño ve la anulación',(select count(*)::text from public.s35_sale_reversals)||'/'||(select count(*) from jsonb_array_elements(public.s35_my_fayuca_summary()->'recent') x where x->>'kind'='sale_reversal' and (x->>'amount')::numeric=250),'1/1');
select prueba.soy('b');
select prueba.igual('B no ve anulaciones de A',(select count(*)::text from public.s35_sale_reversals),'0');
select prueba.soy('admin');
-- Dos piezas de regreso en la Fayuca para la prueba de ventas simultáneas del final.
select count(*) from unnest(public.s35_admin_transfer_stock(prueba.id('fa'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf1'),'quantity',2)),gen_random_uuid()));

select prueba.igual('abono parcial sin duplicar',(select sum(amount_mxn)::text from public.s35_payments),'200.00');
select prueba.falla('abono no excede saldo',format('select public.s35_register_payment(%L,301,gen_random_uuid())',prueba.id('fa')),'excede');
select prueba.falla('no regresa a pendientes lo ya vendido','select prueba.entrega(''l2'','''',7,false)','suficientes');
select prueba.falla('modalidad fija con movimientos',format('select public.s35_admin_save_fayuca(%L,''Fayuca A'',''owned'',true)',prueba.id('a')),'modalidad');
select public.s35_admin_save_fayuca(prueba.id('a'),'Fayuca A','consignment',false);
select prueba.falla('suspendida no vende',format('select public.s35_register_sale(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'no autorizada');
select public.s35_register_payment(prueba.id('fa'),50,gen_random_uuid());
select prueba.igual('suspendida sí abona',(select sum(amount_mxn)::text from public.s35_payments),'250.00');
select public.s35_admin_save_fayuca(prueba.id('a'),'Fayuca A','consignment',true);

-- Inventario propio mediante pedido.
select prueba.soy('own');
insert into prueba.ids select 'po',order_id from public.get_or_create_editable_order();
insert into prueba.ids select 'o1',public.s35_add_order_item_with_destination(prueba.id('po'),prueba.id('perf3'),20,0,null,'dama','fayuca_restock');
insert into prueba.ids select 'o2',public.s35_add_order_item_with_destination(prueba.id('po'),prueba.id('perf3'),10,0,null,'caballero','fayuca_restock');
select count(*) from public.confirm_order(prueba.id('po'));
select prueba.soy('admin');
select prueba.falla('propio por pedido: primera caja incompleta','select prueba.entrega(''o1'','''',20,true,''PAGO-0'')','30');
select prueba.falla('propio por pedido: exige pago','select prueba.caja(null)','liquidado');
select prueba.igual('propio por pedido: caja de 30',prueba.caja('PAGO-0'),'30');
select prueba.igual('propio por pedido: $200 por pieza',(select sum(quantity*unit_cost_mxn)::text from public.s35_receipts where fayuca_id=prueba.id('fo')),'6000.00');
select prueba.falla('propio: regresar exige conciliar el pago','select prueba.caja(null,false)','conciliación');

-- Inventario propio por transferencia.
insert into prueba.ids values('fs',public.s35_admin_save_fayuca(prueba.id('sin'),'Fayuca S','owned',true));
select prueba.falla('propio: primera caja de 29',format('select public.s35_admin_transfer_stock(%L,%L,gen_random_uuid(),''PAGO'')',prueba.id('fs'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',29))),'30');
select prueba.falla('propio: devolver exige conciliación',format('select public.s35_admin_return_stock(%L,%L,1,gen_random_uuid())',prueba.id('fo'),prueba.id('perf3')),'conciliación');
select prueba.falla('propio: exige pago',format('select public.s35_admin_transfer_stock(%L,%L,gen_random_uuid())',prueba.id('fs'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',30))),'pago');
select count(*) from unnest(public.s35_admin_transfer_stock(prueba.id('fs'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',30)),gen_random_uuid(),'PAGO-1'));
select count(*) from unnest(public.s35_admin_transfer_stock(prueba.id('fs'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',2)),gen_random_uuid(),'PAGO-2'));
select prueba.igual('propio: $200 por pieza y resurtido sin mínimo',(select sum(quantity*unit_cost_mxn)::text from public.s35_transfers),'6400.00');
select prueba.soy('sin');
select count(*) from (select public.s35_register_sale(prueba.id('fs'),prueba.id('perf2'),1,gen_random_uuid())) x;
select prueba.igual('propio: vender no genera deuda',(select sum(quantity*unit_cost_mxn)::text from public.s35_sales),'0.00');
select prueba.soy('admin');
select public.s35_admin_cancel_sale(id,'Captura doble') from public.s35_sales where fayuca_id=prueba.id('fs');
select prueba.igual('propio: anular solo regresa la pieza',(select on_hand::text from public.s35_inventory where fayuca_id=prueba.id('fs')),'32');

-- Funciones de administración vigentes en producción (S26) sobre pedidos con Fayuca.
select prueba.soy('admin');
select prueba.falla('S26: no mueve un pedido con entregas de Fayuca',format('select * from public.admin_move_order(%L,%L)',prueba.id('pa'),prueba.id('corte2')),'entregas registradas');
select count(*) from public.admin_add_order_items(prueba.id('corte'),prueba.id('a'),jsonb_build_array(jsonb_build_object('perfume_id',prueba.id('perf2'),'quantity',1,'sample_quantity',3)),gen_random_uuid());
select prueba.igual('S26: agregar perfumes conserva destinos y entra como habitual',(select count(*)||'/'||count(l.order_item_id) from public.order_items i left join public.s35_order_lines l on l.order_item_id=i.id where i.order_id=prueba.id('pa')),'4/2');
select prueba.soy('b');
insert into prueba.ids select 'pb2',order_id from public.get_or_create_editable_order();
insert into prueba.ids select 'm1',public.s35_add_order_item_with_destination(prueba.id('pb2'),prueba.id('perf2'),1,1,null,null,'fayuca_restock');
select count(*) from public.confirm_order(prueba.id('pb2'));
select prueba.soy('admin');
select count(*) from public.admin_move_order(prueba.id('pb2'),prueba.id('corte2'),'Prueba');
select prueba.igual('S26: mover sin entregas conserva el destino',(select o.cycle_id=prueba.id('corte2') from public.orders o where o.id=prueba.id('pb2'))||'/'||(select destination from public.s35_order_lines where order_item_id=prueba.id('m1')),'true/fayuca_restock');

-- Archivado: el método anterior se bloquea y el nuevo conserva recepciones.
select prueba.soy('admin');
select prueba.falla('no archiva con pendientes',format('select public.s35_admin_archive_delivery_cycle(%L)',prueba.id('corte')),'pendientes');
select count(*) from public.s35_admin_set_delivery_units(
 (select array_agg(delivery_key order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),
 (select array_agg(order_item_id order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),
 (select array_agg(quantity+sample_quantity order by delivery_key) from public.admin_get_delivery_items_v28(prueba.id('corte')) where not delivered),true);
select prueba.falla('archivado anterior bloqueado con Fayuca',format('select public.admin_archive_delivery_cycle_v28(%L)',prueba.id('corte')),'acreditada');
select public.s35_admin_archive_delivery_cycle(prueba.id('corte'));
select prueba.igual('archivar conserva recepciones',(select sum(quantity)::text from public.s35_receipts r where not exists(select 1 from public.s35_receipt_reversals x where x.receipt_id=r.id)),'41');

reset role; set role anon; select prueba.soy('nadie');
select prueba.falla('anónimo sin lectura','select * from public.s35_inventory','permission denied');
select prueba.falla('anónimo sin funciones',format('select public.s35_register_sale(%L,%L,1,gen_random_uuid())',prueba.id('fa'),prueba.id('perf1')),'permission denied');
reset role;
select prueba.igual('conciliación de unidades perf1',(select sum(on_hand)::text from public.s35_inventory where perfume_id=prueba.id('perf1')),'98');
