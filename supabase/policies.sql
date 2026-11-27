-- ============================================================================
-- Santana OS — políticas de acesso (RLS)
-- Rode DEPOIS de schema.sql para reaplicar as permissões sem recriar tabelas.
-- O RLS é a proteção real dos dados: a chave anon do app é pública.
-- ============================================================================

-- Funções auxiliares ---------------------------------------------------------

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active = true
  );
$$;

-- RLS ligado em todas as tabelas ---------------------------------------------

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.vehicles enable row level security;
alter table public.service_orders enable row level security;
alter table public.service_order_items enable row level security;
alter table public.service_catalog enable row level security;
alter table public.settings enable row level security;
alter table public.os_counters enable row level security;

-- Perfis ---------------------------------------------------------------------

drop policy if exists "profiles: membros leem" on public.profiles;
create policy "profiles: membros leem" on public.profiles
  for select to authenticated using (public.is_member());

drop policy if exists "profiles: atualiza próprio perfil ou admin" on public.profiles;
create policy "profiles: atualiza próprio perfil ou admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: admin exclui" on public.profiles;
create policy "profiles: admin exclui" on public.profiles
  for delete to authenticated using (public.is_admin());

-- Clientes -------------------------------------------------------------------

drop policy if exists "clients: membros leem" on public.clients;
create policy "clients: membros leem" on public.clients
  for select to authenticated using (public.is_member());

drop policy if exists "clients: membros criam" on public.clients;
create policy "clients: membros criam" on public.clients
  for insert to authenticated with check (public.is_member());

drop policy if exists "clients: membros atualizam" on public.clients;
create policy "clients: membros atualizam" on public.clients
  for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "clients: admin exclui" on public.clients;
create policy "clients: admin exclui" on public.clients
  for delete to authenticated using (public.is_admin());

-- Veículos -------------------------------------------------------------------

drop policy if exists "vehicles: membros leem" on public.vehicles;
create policy "vehicles: membros leem" on public.vehicles
  for select to authenticated using (public.is_member());

drop policy if exists "vehicles: membros criam" on public.vehicles;
create policy "vehicles: membros criam" on public.vehicles
  for insert to authenticated with check (public.is_member());

drop policy if exists "vehicles: membros atualizam" on public.vehicles;
create policy "vehicles: membros atualizam" on public.vehicles
  for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "vehicles: admin exclui" on public.vehicles;
create policy "vehicles: admin exclui" on public.vehicles
  for delete to authenticated using (public.is_admin());

-- Ordens de serviço ----------------------------------------------------------

drop policy if exists "orders: membros leem" on public.service_orders;
create policy "orders: membros leem" on public.service_orders
  for select to authenticated using (public.is_member());

drop policy if exists "orders: membros criam" on public.service_orders;
create policy "orders: membros criam" on public.service_orders
  for insert to authenticated with check (public.is_member());

drop policy if exists "orders: membros atualizam" on public.service_orders;
create policy "orders: membros atualizam" on public.service_orders
  for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "orders: admin exclui" on public.service_orders;
create policy "orders: admin exclui" on public.service_orders
  for delete to authenticated using (public.is_admin());

-- Itens da OS -----------------------------------------------------------------

drop policy if exists "items: membros leem" on public.service_order_items;
create policy "items: membros leem" on public.service_order_items
  for select to authenticated using (public.is_member());

drop policy if exists "items: membros criam" on public.service_order_items;
create policy "items: membros criam" on public.service_order_items
  for insert to authenticated with check (public.is_member());

drop policy if exists "items: membros atualizam" on public.service_order_items;
create policy "items: membros atualizam" on public.service_order_items
  for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "items: membros excluem" on public.service_order_items;
create policy "items: membros excluem" on public.service_order_items
  for delete to authenticated using (public.is_member());

-- Catálogo de serviços --------------------------------------------------------

drop policy if exists "catalog: membros leem" on public.service_catalog;
create policy "catalog: membros leem" on public.service_catalog
  for select to authenticated using (public.is_member());

drop policy if exists "catalog: admin gerencia" on public.service_catalog;
create policy "catalog: admin gerencia" on public.service_catalog
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Configurações da oficina ----------------------------------------------------

drop policy if exists "settings: membros leem" on public.settings;
create policy "settings: membros leem" on public.settings
  for select to authenticated using (public.is_member());

drop policy if exists "settings: admin gerencia" on public.settings;
create policy "settings: admin gerencia" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Grants ----------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.vehicles,
  public.service_orders, public.service_order_items, public.service_catalog, public.settings
  to authenticated;

revoke all on public.profiles, public.clients, public.vehicles,
  public.service_orders, public.service_order_items, public.service_catalog,
  public.settings, public.os_counters from anon;

revoke all on function public.next_os_number() from public;
revoke all on function public.assign_os_number() from public;
grant execute on function public.next_os_number() to authenticated;
