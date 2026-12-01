-- ============================================================================
-- Santana OS — cache da consulta de placa
--
-- Execute este arquivo no SQL Editor se você já tinha rodado o schema.sql
-- antes de ativar a consulta de placa. Em uma instalação nova, o schema.sql
-- já cria esta tabela.
--
-- A tabela guarda o resultado por placa para não cobrar a mesma consulta de
-- novo. Somente a Edge Function (service_role) acessa; o app nunca lê direto.
-- ============================================================================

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
