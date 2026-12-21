-- Integration tests: synthetic fixtures, always rolled back, no real order updates.
begin;
do $$
declare
 aid uuid; pid uuid; cid uuid; oid uuid; item uuid; k text; pending integer; done integer; r integer;
begin
 select id into aid from public.profiles where role='admin' and status='active' order by created_at limit 1;
 select p.id into pid from public.perfumes p join public.perfume_keys pk on pk.perfume_id=p.id
 where p.category::text in ('caballero','dama') limit 1;
 if aid is null or pid is null then raise exception 'Test requires admin and perfume reference'; end if;
 perform set_config('request.jwt.claim.sub',aid::text,true);
 insert into public.order_cycles(name,order_day,cutoff_at,active,cycle_type,reason,created_by)
 values('S28 ROLLBACK TEST '||gen_random_uuid(),current_date+100,now()+interval '100 days',false,'extraordinary','Rollback only',aid) returning id into cid;
 insert into public.orders(user_id,cycle_id,status,folio,confirmed_at)
 values(aid,cid,'confirmed','TEST-'||gen_random_uuid(),now()) returning id into oid;
 insert into public.order_items(order_id,perfume_id,quantity,sample_quantity,customer_note)
 values(oid,pid,1,2,'TEST CLIENT') returning id into item;
 perform public.admin_activate_delivery_cycle(cid);
 k:=item::text||':client:1';
 -- One initially, then edited to three before delivery.
 update public.order_items set quantity=3 where id=item;
 select sum(quantity) into pending from public.admin_get_delivery_items_v28(cid) where not delivered;
 if pending is distinct from 3 then raise exception 'FAIL edited 1 to 3: %',pending; end if;
 -- Stale quantity must not be marked accidentally.
 begin
  perform public.admin_set_delivery_units_v28(array[k],array[item],array[1],true);
  raise exception 'FAIL accepted stale unit count' using errcode='XX000';
 exception when others then
  if sqlstate='XX000' or sqlerrm not like 'Las cantidades cambiaron%' then raise; end if;
 end;
 r:=public.admin_set_delivery_units_v28(array[k],array[item],array[3],true);
 if r<>3 then raise exception 'FAIL mark three'; end if;
 -- Extra units after delivery are pending; the three original remain delivered.
 update public.order_items set quantity=5 where id=item;
 select sum(quantity) filter(where not delivered),sum(quantity) filter(where delivered)
 into pending,done from public.admin_get_delivery_items_v28(cid);
 if pending is distinct from 2 or done is distinct from 3 then raise exception 'FAIL partial delivery % %',pending,done; end if;
 r:=public.admin_set_delivery_units_v28(array[k||':pending'],array[item],array[2],true);
 if r<>2 or (select sum(quantity) from public.admin_get_delivery_items_v28(cid) where delivered)<>5 then raise exception 'FAIL mark extra units'; end if;
 r:=public.admin_set_delivery_units_v28(array[k],array[item],array[5],false);
 if r<>5 or (select sum(quantity) from public.admin_get_delivery_items_v28(cid) where not delivered)<>5 then raise exception 'FAIL undo'; end if;
 -- Two sample units retain separate keys and the exact count.
 if (select count(*) from public.admin_get_delivery_items_v28(cid) where sample_quantity=1)<>2 then raise exception 'FAIL sample units'; end if;
 update public.order_items set customer_note=null where id=item;
 if (select sum(quantity) from public.admin_get_delivery_items_v28(cid) where delivery_kind='admin_stock')<>5 then raise exception 'FAIL stock quantity'; end if;
 update public.order_items set customer_note='ANA (2), LUIS (3)' where id=item;
 if (select sum(quantity) from public.admin_get_delivery_items_v28(cid) where delivery_kind='direct_client')<>5 then raise exception 'FAIL two clients'; end if;
 -- Old marking RPC remains available and snapshots its original quantity.
 update public.order_items set customer_note='TEST CLIENT',quantity=1 where id=item;
 perform public.admin_set_delivery_item(k,item,true);
 update public.order_items set quantity=3 where id=item;
 select sum(quantity) filter(where not delivered),sum(quantity) filter(where delivered)
 into pending,done from public.admin_get_delivery_items_v28(cid);
 if pending is distinct from 2 or done is distinct from 1 then raise exception 'FAIL legacy snapshot % %',pending,done; end if;
end
$$;
rollback;
select 'PASS: quantity edits, stale guard, partial delivery, mark extra, undo, samples, stock, several clients, legacy snapshot; rolled back' as result;
