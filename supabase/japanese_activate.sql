-- APPROVAL REQUIRED. Run only AFTER installation verification and fingerprint comparison.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if not exists(select 1 from public.learning_languages where code='ja-JP' and tts_locale='ja-JP' and not can_explain)
 or not exists(select 1 from pg_constraint where conrelid='public.learning_collections'::regclass and conname='learning_collections_proficiency_level_check' and convalidated and pg_get_constraintdef(oid) like '%N5%' and pg_get_constraintdef(oid) like '%N1%')
 or to_regprocedure('public.noted_japanese_discover(uuid,text,text)') is null
 or to_regprocedure('public.noted_japanese_preferences(uuid,jsonb)') is null
 then raise exception 'Japanese dependencies not installed';end if;
 if obj_description('public.noted_japanese_discover(uuid,text,text)'::regprocedure,'pg_proc') is distinct from 'noted-japanese-v1'
 or obj_description('public.noted_japanese_preferences(uuid,jsonb)'::regprocedure,'pg_proc') is distinct from 'noted-japanese-v1'
 or not has_function_privilege('authenticated','public.noted_japanese_discover(uuid,text,text)','execute')
 or not has_function_privilege('authenticated','public.noted_japanese_preferences(uuid,jsonb)','execute')
 or has_function_privilege('anon','public.noted_japanese_discover(uuid,text,text)','execute')
 or has_function_privilege('anon','public.noted_japanese_preferences(uuid,jsonb)','execute')
 or exists(select 1 from pg_class where oid in ('public.learning_languages'::regclass,'public.learning_collections'::regclass,'public.words'::regclass) and not relrowsecurity)
 then raise exception 'Japanese ownership or RPC permissions not verified';end if;
 if (select count(*) from public.noted_japanese_bank())<>30 or exists(select 1 from public.noted_japanese_bank() item group by item->>'level' having count(*)<>6) then raise exception 'Japanese bank incomplete';end if;
end $$;
-- Add a capability bit without changing existing activation flags or ownership filters.
do $$declare definition text;begin
 definition:=pg_get_functiondef('public.noted_collections_snapshot()'::regprocedure);
 if position('''japanese_ready''' in definition)=0 then
  if position('''learning_ready'',true' in replace(definition,' ',''))=0 then raise exception 'Phase 2 must already be verified and activated';end if;
  definition:=regexp_replace(definition,'''learning_ready''\s*,\s*true','''japanese_ready'',true,''learning_ready'',true');
  execute definition;
 end if;
end $$;
commit;
