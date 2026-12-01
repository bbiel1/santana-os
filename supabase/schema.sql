-- ============================================================================
-- Santana OS — schema completo do Supabase
-- Execute este arquivo inteiro no SQL Editor do seu projeto.
-- Depois crie o primeiro usuário em Authentication > Users (ele vira admin).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Utilidades
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Perfis
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'mechanic' check (role in ('admin', 'mechanic')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Primeiro usuário do projeto vira admin; os demais entram como mecânicos.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_first boolean;
  display_name text;
begin
  select not exists (select 1 from public.profiles) into is_first;
  display_name := coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    split_part(coalesce(new.email, 'usuário'), '@', 1)
  );

  insert into public.profiles (id, full_name, role)
  values (new.id, display_name, case when is_first then 'admin' else 'mechanic' end)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Impede que um mecânico promova a si mesmo ou reative usuários.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.active is distinct from old.active then
      raise exception 'Somente administradores podem alterar perfil ou situação de usuários.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Clientes, veículos e ordens
-- ----------------------------------------------------------------------------

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null default '',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clients_name_idx on public.clients (name);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  plate text not null default '',
  make text not null default '',
  model text not null default '',
  year int,
  color text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_client_idx on public.vehicles (client_id);
create index if not exists vehicles_plate_idx on public.vehicles (plate);

create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  client_id uuid not null references public.clients(id) on delete restrict,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  status text not null default 'aberta' check (status in ('aberta', 'em_andamento', 'aguardando_peca', 'concluida', 'entregue', 'cancelada')),
  complaint text not null default '',
  diagnosis text not null default '',
  km int,
  fuel_level text,
  discount numeric(12,2) not null default 0 check (discount >= 0),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  delivered_at timestamptz
);

create index if not exists service_orders_client_idx on public.service_orders (client_id);
create index if not exists service_orders_status_idx on public.service_orders (status);
create index if not exists service_orders_updated_idx on public.service_orders (updated_at desc);

create table if not exists public.service_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders(id) on delete cascade,
  kind text not null default 'servico' check (kind in ('servico', 'peca')),
  description text not null,
  qty numeric(10,2) not null default 1 check (qty > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  done boolean not null default false,
  done_by uuid references auth.users(id) on delete set null,
  done_by_name text,
  done_at timestamptz,
  position int not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists service_order_items_order_idx on public.service_order_items (order_id);

create table if not exists public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_price numeric(12,2) not null default 0 check (default_price >= 0),
  estimated_minutes int not null default 0,
  active boolean not null default true,
  position int not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id boolean primary key default true check (id),
  workshop_name text not null default 'Mecânica Santana',
  phone text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  address text not null default '',
  district text not null default '',
  city text not null default '',
  state text not null default '',
  cnpj text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now()
);

-- Numeração automática: OS-2026-0001, OS-2026-0002...
create table if not exists public.os_counters (
  year int primary key,
  last_number int not null default 0
);

create or replace function public.next_os_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y int := extract(year from current_date)::int;
  n int;
begin
  insert into public.os_counters (year, last_number)
  values (y, 1)
  on conflict (year) do update set last_number = public.os_counters.last_number + 1
  returning last_number into n;

  return 'OS-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

create or replace function public.assign_os_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.number is null or btrim(new.number) = '' then
    new.number := public.next_os_number();
  end if;
  return new;
end;
$$;

drop trigger if exists assign_os_number on public.service_orders;
create trigger assign_os_number
  before insert on public.service_orders
  for each row execute function public.assign_os_number();

drop trigger if exists set_clients_updated_at on public.clients;
create trigger set_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists set_vehicles_updated_at on public.vehicles;
create trigger set_vehicles_updated_at
  before update on public.vehicles
  for each row execute function public.set_updated_at();

drop trigger if exists set_orders_updated_at on public.service_orders;
create trigger set_orders_updated_at
  before update on public.service_orders
  for each row execute function public.set_updated_at();

drop trigger if exists set_settings_updated_at on public.settings;
create trigger set_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Permissões / RLS
-- ----------------------------------------------------------------------------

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

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.vehicles enable row level security;
alter table public.service_orders enable row level security;
alter table public.service_order_items enable row level security;
alter table public.service_catalog enable row level security;
alter table public.settings enable row level security;
alter table public.os_counters enable row level security;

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

drop policy if exists "catalog: membros leem" on public.service_catalog;
create policy "catalog: membros leem" on public.service_catalog
  for select to authenticated using (public.is_member());

drop policy if exists "catalog: admin gerencia" on public.service_catalog;
create policy "catalog: admin gerencia" on public.service_catalog
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings: membros leem" on public.settings;
create policy "settings: membros leem" on public.settings
  for select to authenticated using (public.is_member());

drop policy if exists "settings: admin gerencia" on public.settings;
create policy "settings: admin gerencia" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Grants: o RLS continua sendo a barreira principal.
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

-- ----------------------------------------------------------------------------
-- Realtime
-- ----------------------------------------------------------------------------

alter table public.service_orders replica identity full;
alter table public.service_order_items replica identity full;

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['service_orders', 'service_order_items', 'clients', 'vehicles'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Dados iniciais
-- ----------------------------------------------------------------------------

insert into public.settings (id, workshop_name, phone, whatsapp, email, address, district, city, state, notes)
values (
  true,
  'Mecânica Santana',
  '(11) 4533-3415',
  '(11) 97511-6140',
  'contato@mecanicasantana.com.br',
  'R. Névio Borgonovi, 785',
  'Jd. Pacaembu',
  'Jundiaí',
  'SP',
  'Tradição desde 1989. Cuidando do seu carro com transparência.'
)
on conflict (id) do nothing;

insert into public.service_catalog (name, default_price, estimated_minutes, position)
select *
from (values
  ('Revisão de freios', 0::numeric, 90, 1),
  ('Diagnóstico de motor com scanner', 0::numeric, 60, 2),
  ('Elétrica automotiva', 0::numeric, 90, 3),
  ('Manutenção de câmbio', 0::numeric, 120, 4),
  ('Suspensão e direção', 0::numeric, 120, 5),
  ('Troca de óleo e filtros', 0::numeric, 40, 6)
) as seed(name, default_price, estimated_minutes, position)
where not exists (select 1 from public.service_catalog);

-- ----------------------------------------------------------------------------
-- Cache da consulta de placa (Edge Function consulta-placa)
-- ----------------------------------------------------------------------------

create table if not exists public.plate_lookups (
  plate text primary key,
  result text not null default 'found' check (result in ('found', 'not_found')),
  payload jsonb,
  provider text not null default 'consultadeplaca',
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists plate_lookups_expires_at_idx
  on public.plate_lookups (expires_at);

alter table public.plate_lookups enable row level security;

-- Sem políticas para anon/authenticated: de propósito. A Edge Function usa a
-- service_role key e é a única que lê ou grava nesta tabela.
revoke all on public.plate_lookups from anon, authenticated;
grant all on public.plate_lookups to service_role;

comment on table public.plate_lookups is
  'Cache de consultas de placa usadas pela Edge Function consulta-placa.';
