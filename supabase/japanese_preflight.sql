-- READ ONLY. Verify actual installation; no user functions or data-writing RPCs are invoked.
begin read only;
select jsonb_build_object(
 'phase2_ready',position('''learning_ready'',true' in replace(pg_get_functiondef('public.noted_collections_snapshot()'::regprocedure),' ',''))>0,
 'existing_languages',(select jsonb_agg(code order by code) from public.learning_languages),
 'level_constraint',(select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.learning_collections'::regclass and conname='learning_collections_proficiency_level_check'),
 'learning_details',exists(select 1 from pg_attribute where attrelid='public.words'::regclass and attname='learning_details' and not attisdropped),
 'owner_rls',not exists(select 1 from pg_class where oid in ('public.learning_collections'::regclass,'public.words'::regclass) and not relrowsecurity),
 'collections_marker',obj_description('public.learning_collections'::regclass),
 'already_installed',to_regprocedure('public.noted_japanese_discover(uuid,text,text)') is not null
) as noted_japanese_preflight;
rollback;
