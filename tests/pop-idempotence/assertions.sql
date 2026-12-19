-- Run after fixture and migration, only in disposable PostgreSQL.
do $test$
declare a jsonb; b jsonb; c jsonb; req uuid:='10000000-0000-4000-8000-000000000001'; u uuid:='00000000-0000-4000-8000-000000000001';
begin
  perform set_config('test.uid',u::text,false);
  a:=public.mf_pop_open_safe(req);
  if jsonb_array_length(a->'cards')<>5 or (a->'state'->>'stock')::int<>2 then raise exception 'first draw'; end if;
  b:=public.mf_pop_open_safe(req);
  if a->'cards'<>b->'cards' or a->'fresh'<>b->'fresh' or (select sum(n) from public.inv where uid=u)<>5 then raise exception 'replay changed result'; end if;
  c:=public.mf_pop_open_safe('10000000-0000-4000-8000-000000000002',true,false);
  if (c->'state'->>'stock')::int<>1 then raise exception 'non-admin free bypass'; end if;
  b:=public.mf_pop_open_safe(req);
  if (b->'state'->>'stock')::int<>1 or a->'cards'<>b->'cards' then raise exception 'stale state'; end if;
  begin perform public.mf_pop_open_safe(req,false,true);raise exception 'expected request conflict';
  exception when others then if sqlerrm<>'pop_request_conflict' then raise; end if; end;
  a:=public.mf_pop_open_safe('10000000-0000-4000-8000-000000000003',false,true);
  b:=public.mf_pop_open_safe('10000000-0000-4000-8000-000000000003',false,true);
  if a->'cards'<>b->'cards' or (b->'state'->>'popGift')::int<>0 or (select sum(n) from public.inv where uid=u)<>15 then raise exception 'gift replay';end if;
  perform public.mf_pop_open_safe('10000000-0000-4000-8000-000000000004');
  begin perform public.mf_pop_open_safe('10000000-0000-4000-8000-000000000005');raise exception 'expected empty';
  exception when others then if sqlerrm<>'no_pack' then raise;end if;end;
  if (select count(*) from mf_pop_private.open_receipts where uid=u)<>4 then raise exception 'failed draw receipt';end if;
  perform set_config('test.uid','00000000-0000-4000-8000-000000000002',false);
  c:=public.mf_pop_open_safe(req);
  if (c->'state'->>'stock')::int<>2 or (select count(*) from mf_pop_private.open_receipts where request_id=req)<>2 then raise exception 'cross-account replay';end if;
  perform set_config('test.uid','00000000-0000-4000-8000-000000000099',false);
  begin perform public.mf_pop_open_safe(req);raise exception 'expected unauthorized';
  exception when others then if sqlerrm<>'not_member' then raise;end if;end;
  perform set_config('test.uid','00000000-0000-4000-8000-000000000002',false);
  delete from public.docs where path not in ('popcards/PC-1','popcards/PC-2');
  begin perform public.mf_pop_open_safe('10000000-0000-4000-8000-000000000006');raise exception 'expected incomplete';
  exception when others then if sqlerrm<>'pop_incomplete' then raise;end if;end;
  if (select stock from public.pstate where uid=auth.uid())<>2 or (select sum(n) from public.inv where uid=auth.uid())<>5 then raise exception 'partial rollback';end if;
  if has_function_privilege('anon','public.mf_pop_open_safe(uuid,boolean,boolean)','execute') or
     not has_function_privilege('authenticated','public.mf_pop_open_safe(uuid,boolean,boolean)','execute') or
     has_table_privilege('authenticated','mf_pop_private.open_receipts','select') or
     has_schema_privilege('authenticated','mf_pop_private','usage') then raise exception 'permissions';end if;
end $test$;
select 'OK: debit, replay, current state, gift, no pack, cross-account, membership, rollback, permissions' as result;
