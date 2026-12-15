-- Preserve the existing membership, AAL2 and audit policies.
do $$
declare t text;
begin
  foreach t in array array['households','household_members','movements','obligations','payments','document_records','planning_scenarios','record_changes'] loop
    execute format($policy$
      create policy require_totp on public.%I as restrictive for all
      using ((select auth.jwt()->'amr' @> '[{"method":"totp"}]'::jsonb))
      with check ((select auth.jwt()->'amr' @> '[{"method":"totp"}]'::jsonb))
    $policy$, t);
  end loop;
end $$;

alter table public.movements add column archived boolean not null default false,
  add column revision bigint not null default 0;
grant update(archived) on public.movements to authenticated;

create function private.bump_movement_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end $$;
create trigger movement_revision before update on public.movements
for each row execute function private.bump_movement_revision();
create index movements_home_order on public.movements(household_id,created_at desc,id desc) where not archived;

