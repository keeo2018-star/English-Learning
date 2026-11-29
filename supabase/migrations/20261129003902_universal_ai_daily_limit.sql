-- Can follow the base AI Dictionary migration directly.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter table public.noted_ai_user_usage drop constraint noted_ai_user_usage_calls_check;
alter table public.noted_ai_user_usage add constraint noted_ai_user_usage_calls_check check (calls between 0 and 50);

do $migration$
declare
  reservation regprocedure := 'public.noted_ai_reserve(text)'::regprocedure;
  definition text := pg_get_functiondef(reservation);
begin
  if obj_description(reservation, 'pg_proc') is distinct from 'noted-ai-v1' then
    raise exception 'Unexpected AI reservation function version.';
  end if;
  if strpos(definition, 'if u.calls>=5 or p.calls>=50') > 0 then
    execute replace(definition, 'if u.calls>=5 or p.calls>=50', 'if u.calls>=50 or p.calls>=50');
  elsif strpos(definition, 'if u.calls>=public.noted_ai_daily_limit() or p.calls>=50') > 0 then
    execute replace(definition, 'if u.calls>=public.noted_ai_daily_limit() or p.calls>=50', 'if u.calls>=50 or p.calls>=50');
  else
    raise exception 'Unexpected AI reservation quota logic.';
  end if;

  -- Without the old optional migration there is no redemption RPC to disable.
  if to_regprocedure('public.noted_ai_redeem_code(text)') is not null then
    revoke execute on function public.noted_ai_redeem_code(text) from public, anon, authenticated;
  end if;
end
$migration$;

notify pgrst, 'reload schema';
commit;
