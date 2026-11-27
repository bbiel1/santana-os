-- ============================================================================
-- Santana OS — dados iniciais de produção
-- Rode DEPOIS de schema.sql. Pode ser executado mais de uma vez: nada é
-- duplicado e nenhuma alteração feita pelo pai é sobrescrita.
--
-- O catálogo começa com preços zerados de propósito. O pai deve abrir
-- Configurações > Catálogo e colocar o valor de cada serviço.
-- ============================================================================

-- Configurações da oficina ----------------------------------------------------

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

-- Catálogo inicial (somente se estiver vazio) ---------------------------------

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
-- Dados de exemplo (opcional)
-- Descomente apenas se quiser testar a nuvem com clientes e uma OS fictícia.
-- Depois apague pelo próprio app ou com os comandos abaixo.
-- ----------------------------------------------------------------------------
--
-- with novo_cliente as (
--   insert into public.clients (name, phone, notes)
--   values ('Cliente de Teste', '(11) 90000-0000', 'Cadastro de teste da nuvem.')
--   returning id
-- ), novo_veiculo as (
--   insert into public.vehicles (client_id, plate, make, model, year, color)
--   select id, 'TST-1A23', 'Volkswagen', 'Gol 1.6', 2019, 'Prata' from novo_cliente
--   returning id, client_id
-- ), nova_os as (
--   insert into public.service_orders (client_id, vehicle_id, complaint, diagnosis, km, fuel_level)
--   select client_id, id, 'Teste de sincronização entre celular e tablet.', 'Verificação inicial.', 1000, '1/2'
--   from novo_veiculo
--   returning id
-- )
-- insert into public.service_order_items (order_id, kind, description, qty, unit_price, position)
-- select id, 'servico', 'Revisão de freios', 1, 0, 1 from nova_os;
--
-- Para limpar depois, execute:
-- delete from public.service_orders where complaint like 'Teste de sincronização%';
-- delete from public.clients where name = 'Cliente de Teste';
