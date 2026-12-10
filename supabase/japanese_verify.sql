-- READ ONLY. After approval + migration. Does not invoke the Discover writer or snapshot.
begin read only;
select jsonb_build_object(
 'legacy_language_catalog_hash',(select md5(coalesce(string_agg(md5(to_jsonb(l)::text),'' order by md5(to_jsonb(l)::text)),'')) from public.learning_languages l where code<>'ja-JP'),
 'marker',obj_description(to_regprocedure('public.noted_japanese_discover(uuid,text,text)'),'pg_proc'),
 'japanese_catalog',exists(select 1 from public.learning_languages where code='ja-JP' and tts_locale='ja-JP' and not can_explain),
 'jlpt_constraint',exists(select 1 from pg_constraint where conrelid='public.learning_collections'::regclass and conname='learning_collections_proficiency_level_check' and pg_get_constraintdef(oid) like '%N5%' and pg_get_constraintdef(oid) like '%N1%'),
 'snapshot_capability',position('''japanese_ready'',true' in replace(pg_get_functiondef('public.noted_collections_snapshot()'::regprocedure),' ',''))>0,
 'authenticated_can_call',coalesce(has_function_privilege('authenticated',to_regprocedure('public.noted_japanese_discover(uuid,text,text)'),'execute'),false),
 'anonymous_can_call',coalesce(has_function_privilege('anon',to_regprocedure('public.noted_japanese_discover(uuid,text,text)'),'execute'),false),
 'preferences_rpc_installed',to_regprocedure('public.noted_japanese_preferences(uuid,jsonb)') is not null,
 'preferences_anonymous_can_call',coalesce(has_function_privilege('anon',to_regprocedure('public.noted_japanese_preferences(uuid,jsonb)'),'execute'),false),
 'owner_rls',not exists(select 1 from pg_class where oid in ('public.learning_collections'::regclass,'public.words'::regclass) and not relrowsecurity),
 'bad_owners',exists(select 1 from public.words w join public.learning_collections c on c.id=w.collection_id where c.user_id<>w.user_id)
) as noted_japanese_verification;
rollback;
