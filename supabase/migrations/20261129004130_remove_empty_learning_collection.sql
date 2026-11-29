begin;
set local lock_timeout = '3s';

-- Only permit deletion where existing foreign keys preserve related records.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_constraint
    where contype = 'f' and confrelid = 'public.learning_collections'::regclass
      and confdeltype not in ('a', 'r')
  ) then
    raise exception 'Unexpected cascading Collection foreign key.';
  end if;
end
$$;

create function public.noted_remove_empty_collection(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;

  delete from public.learning_collections
  where id = p_id and user_id = owner_id
    and not (target_language = 'en' and explanation_language = 'zh-CN');
  return found;
end
$$;

revoke all on function public.noted_remove_empty_collection(uuid) from public, anon, authenticated;
grant execute on function public.noted_remove_empty_collection(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
