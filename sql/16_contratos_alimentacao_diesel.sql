-- 16 – Contratos (equipamento, alimentação, alojamento, serviço), medição de equipamentos,
--      controle diário de refeições, entradas de diesel e capacidade de tanque.
--      Tudo auditado pelo trigger audita() (rastreio de quem lançou). Custo real passa a incluir
--      refeições registradas e medições de equipamento aprovadas.

-- 1) Contratos ------------------------------------------------------------------------------
create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  tipo text not null check (tipo in ('equipamento', 'alimentacao', 'alojamento', 'servico')),
  numero text,
  status text not null default 'vigente' check (status in ('rascunho', 'vigente', 'suspenso', 'encerrado')),
  -- contratado (dados para o PDF padronizado)
  contratado text not null,
  documento text,                 -- CNPJ ou CPF
  endereco text,
  representante text,
  telefone text,
  email text,
  dados_bancarios text,           -- banco/agência/conta ou PIX
  -- objeto e preço
  objeto text,
  equipamento_id uuid references public.equipamentos(id) on delete set null,
  modalidade text check (modalidade in ('hora', 'dia', 'mes', 'producao', 'refeicao', 'diaria', 'global')),
  valor_unitario numeric(14, 2),
  unidade text,
  franquia numeric(10, 2),        -- horas mínimas/mês (equipamento) ou quantidade mínima
  valor_mensal numeric(14, 2),
  valor_global numeric(14, 2),
  valor_cafe numeric(10, 2),      -- alimentação
  valor_almoco numeric(10, 2),
  valor_jantar numeric(10, 2),
  vagas int,                      -- alojamento
  endereco_imovel text,
  combustivel_por text check (combustivel_por in ('contratante', 'contratado')),
  operador_por text check (operador_por in ('contratante', 'contratado')),
  manutencao_por text check (manutencao_por in ('contratante', 'contratado')),
  -- prazo e pagamento
  inicio date,
  fim date,
  forma_pagamento text,
  prazo_pagamento text,
  foro text default 'Sousa/PB',
  clausulas text,                 -- condições específicas
  observacao text,
  anexo_caminho text,             -- contrato original assinado (bucket documentos)
  anexo_nome text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz default now()
);
create index if not exists contratos_obra_idx on public.contratos (obra_id, tipo);
create index if not exists contratos_equip_idx on public.contratos (equipamento_id);
alter table public.contratos enable row level security;
create policy contratos_sel on public.contratos for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife,apontador}'::text[]));
create policy contratos_ins on public.contratos for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy contratos_upd on public.contratos for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy contratos_del on public.contratos for delete using (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create trigger audita_contratos after insert or update or delete on public.contratos for each row execute function audita();

-- 2) Medição de equipamentos (locados / terceiros) ---------------------------------------------
create table if not exists public.equip_medicoes (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  contrato_id uuid references public.contratos(id) on delete set null,
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  periodo_ini date not null,
  periodo_fim date not null,
  dias_trabalhados numeric(6, 1),
  dias_disposicao numeric(6, 1),
  dias_parado numeric(6, 1),
  horas numeric(10, 1),
  quantidade numeric(12, 4),      -- na unidade do contrato (h, dia, mês, viagem)
  valor_unitario numeric(14, 2),
  valor_bruto numeric(14, 2),
  desconto_diesel numeric(14, 2) default 0,
  outros_descontos numeric(14, 2) default 0,
  valor_liquido numeric(14, 2),
  status text not null default 'rascunho' check (status in ('rascunho', 'conferida', 'aprovada', 'paga')),
  observacao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz default now(),
  unique (equipamento_id, periodo_ini, periodo_fim)
);
create index if not exists equip_medicoes_obra_idx on public.equip_medicoes (obra_id, periodo_fim);
create index if not exists equip_medicoes_contrato_idx on public.equip_medicoes (contrato_id);
alter table public.equip_medicoes enable row level security;
create policy equip_med_sel on public.equip_medicoes for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy equip_med_ins on public.equip_medicoes for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy equip_med_upd on public.equip_medicoes for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy equip_med_del on public.equip_medicoes for delete using (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create trigger audita_equip_medicoes after insert or update or delete on public.equip_medicoes for each row execute function audita();

-- 3) Diesel: entradas (compras / carregamento da melosa ou tanque) e capacidade de tanque ------------
create table if not exists public.diesel_entradas (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  data date not null,
  fornecedor text,
  nota_fiscal text,
  litros numeric(10, 1) not null check (litros > 0),
  preco_litro numeric(10, 4),
  valor numeric(14, 2) generated always as (round(litros * preco_litro, 2)) stored,
  destino_equipamento_id uuid references public.equipamentos(id) on delete set null,   -- melosa/comboio que recebeu
  anexo_caminho text,
  anexo_nome text,
  observacao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz default now()
);
create index if not exists diesel_entradas_obra_idx on public.diesel_entradas (obra_id, data);
create index if not exists diesel_entradas_destino_idx on public.diesel_entradas (destino_equipamento_id);
alter table public.diesel_entradas enable row level security;
create policy diesel_ent_sel on public.diesel_entradas for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy diesel_ent_ins on public.diesel_entradas for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[]));
create policy diesel_ent_upd on public.diesel_entradas for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[]));
create policy diesel_ent_del on public.diesel_entradas for delete using (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create trigger audita_diesel_entradas after insert or update or delete on public.diesel_entradas for each row execute function audita();

alter table public.equipamentos add column if not exists capacidade_tanque_l numeric(8, 1);

-- 4) Alimentação: quem se alimenta e registro diário de refeições ------------------------------
alter table public.funcionarios add column if not exists alimentacao boolean not null default false;
alter table public.funcionarios add column if not exists alojamento_contrato_id uuid references public.contratos(id) on delete set null;
create index if not exists funcionarios_aloj_idx on public.funcionarios (alojamento_contrato_id);

create table if not exists public.refeicoes (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  data date not null,
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  contrato_id uuid references public.contratos(id) on delete set null,
  cafe boolean not null default false,
  almoco boolean not null default false,
  jantar boolean not null default false,
  observacao text,
  registrado_por uuid default auth.uid(),
  registrado_em timestamptz default now(),
  unique (funcionario_id, data)
);
create index if not exists refeicoes_obra_data_idx on public.refeicoes (obra_id, data);
create index if not exists refeicoes_contrato_idx on public.refeicoes (contrato_id);
alter table public.refeicoes enable row level security;
create policy refeicoes_sel on public.refeicoes for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy refeicoes_ins on public.refeicoes for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy refeicoes_upd on public.refeicoes for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy refeicoes_del on public.refeicoes for delete using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create trigger audita_refeicoes after insert or update or delete on public.refeicoes for each row execute function audita();

create table if not exists public.refeicoes_extras (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  data date not null,
  contrato_id uuid references public.contratos(id) on delete set null,
  descricao text not null,
  quantidade numeric(8, 1) not null default 1,
  valor_unitario numeric(10, 2),
  autorizado_por text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz default now()
);
create index if not exists refeicoes_extras_obra_idx on public.refeicoes_extras (obra_id, data);
create index if not exists refeicoes_extras_contrato_idx on public.refeicoes_extras (contrato_id);
alter table public.refeicoes_extras enable row level security;
create policy ref_extra_sel on public.refeicoes_extras for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy ref_extra_ins on public.refeicoes_extras for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy ref_extra_upd on public.refeicoes_extras for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create policy ref_extra_del on public.refeicoes_extras for delete using (tem_perfil(obra_id, '{admin,gestor,auxiliar}'::text[]));
create trigger audita_refeicoes_extras after insert or update or delete on public.refeicoes_extras for each row execute function audita();

-- valor das refeições do dia pelo contrato (o do registro; senão o contrato de alimentação vigente na data)
create or replace view public.vw_refeicoes_valor with (security_invoker = on) as
 select r.obra_id, r.data, r.id, r.funcionario_id, r.cafe, r.almoco, r.jantar, k.id as contrato_id,
        coalesce(case when r.cafe then k.valor_cafe end, 0) + coalesce(case when r.almoco then k.valor_almoco end, 0)
          + coalesce(case when r.jantar then k.valor_jantar end, 0) as valor
   from public.refeicoes r
   left join lateral (
     select c.* from public.contratos c
      where c.id = r.contrato_id
         or (r.contrato_id is null and c.obra_id = r.obra_id and c.tipo = 'alimentacao' and c.status in ('vigente', 'encerrado')
             and (c.inicio is null or c.inicio <= r.data) and (c.fim is null or c.fim >= r.data))
      order by (c.id = r.contrato_id) desc, c.inicio desc nulls last limit 1) k on true;

-- 5) Custo real: + refeições registradas, + extras, + medições de equipamento aprovadas/pagas -------
create or replace view public.vw_custo_real with (security_invoker = true) as
 select c.obra_id, c.data, c.categoria, 'lancamento'::text as origem, c.descricao, c.valor, c.orcamento_item_id, c.id as ref_id
   from public.custos c
union all
 select r.obra_id, r.data, 'equipamento'::text, 'rdo'::text,
    e.prefixo || ' – ' || trim(to_char(coalesce(re.horas_produtivas, 0) + coalesce(re.horas_improdutivas, 0), 'FM990D0')) || ' h'
      || case when ec.custo_hora is null then ' (custo mensal ÷ 30)' else '' end,
    round(case when ec.custo_hora is not null then ec.custo_hora * (coalesce(re.horas_produtivas, 0) + coalesce(re.horas_improdutivas, 0)) else ec.custo_mensal / 30 end, 2),
    null::uuid, re.id
   from public.rdo_equipamentos re join public.rdo r on r.id = re.rdo_id join public.equipamentos e on e.id = re.equipamento_id
   join public.equipamentos_custo ec on ec.equipamento_id = re.equipamento_id
  where (ec.custo_hora is not null or ec.custo_mensal is not null)
    -- equipamento com medição de contrato no período não entra pelo custo-hora (evita contar duas vezes)
    and not exists (select 1 from public.equip_medicoes m where m.equipamento_id = re.equipamento_id and m.status in ('aprovada', 'paga')
                     and r.data between m.periodo_ini and m.periodo_fim)
union all
 select a.obra_id, a.data, 'combustivel'::text, 'abastecimento'::text,
    coalesce(e.prefixo, 'Sem prefixo') || ' – ' || trim(to_char(a.litros, 'FM999G990D0')) || ' l'
      || case when a.preco_litro is null then ' (preço vigente da obra)' else '' end,
    case when a.preco_litro is not null then a.valor else round(a.litros * public.preco_diesel(a.obra_id, a.data), 2) end,
    null::uuid, a.id
   from public.abastecimentos a left join public.equipamentos e on e.id = a.equipamento_id
  where a.preco_litro is not null or public.preco_diesel(a.obra_id, a.data) is not null
union all
 select m.obra_id, m.periodo_fim, 'equipamento'::text, 'medicao_equip'::text,
    coalesce(e.prefixo, '') || ' – medição ' || to_char(m.periodo_ini, 'DD/MM') || ' a ' || to_char(m.periodo_fim, 'DD/MM/YYYY'),
    coalesce(m.valor_liquido, 0), null::uuid, m.id
   from public.equip_medicoes m left join public.equipamentos e on e.id = m.equipamento_id
  where m.status in ('aprovada', 'paga')
union all
 select v.obra_id, v.data, 'alimentacao'::text, 'refeicoes'::text, 'Refeições registradas no dia', sum(v.valor), null::uuid, null::uuid
   from public.vw_refeicoes_valor v group by v.obra_id, v.data having sum(v.valor) > 0
union all
 select x.obra_id, x.data, 'alimentacao'::text, 'refeicoes'::text, 'Extra: ' || x.descricao, round(x.quantidade * coalesce(x.valor_unitario, 0), 2), null::uuid, x.id
   from public.refeicoes_extras x where coalesce(x.valor_unitario, 0) > 0;

grant select, insert, update, delete on public.contratos, public.equip_medicoes, public.diesel_entradas, public.refeicoes, public.refeicoes_extras to authenticated;
grant select on public.vw_refeicoes_valor, public.vw_custo_real to authenticated;
