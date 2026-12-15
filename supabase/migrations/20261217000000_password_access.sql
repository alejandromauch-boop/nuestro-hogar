-- Mantener las políticas de pertenencia al hogar y de autoría. Quitar el requisito de segundo factor.
do $$
declare t text;
begin
  foreach t in array array['households','household_members','movements','obligations','payments','document_records','planning_scenarios','record_changes'] loop
    execute format('create policy require_authenticated on public.%I as restrictive for all
      using (current_user = ''authenticated'' and (select auth.uid()) is not null)
      with check (current_user = ''authenticated'' and (select auth.uid()) is not null)',t);
    execute format('drop policy require_totp on public.%I',t);
    execute format('drop policy require_mfa on public.%I',t);
  end loop;
end $$;
