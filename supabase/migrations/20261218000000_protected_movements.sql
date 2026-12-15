-- Cada pago protegido se contabiliza una sola vez, como gasto realizado.
alter table public.movements add column protected boolean not null default false;
grant update(protected) on public.movements to authenticated;
