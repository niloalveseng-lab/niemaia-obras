-- 14 – Equipamentos: consumo e médias, faixas por tipo, configuração por obra, programação da melosa,
--      fechamento de manutenção com custo, alertas e situação calculada.
-- Escopo ajustado em 03/12/2026 (Nilo): SEM checklist do operador; custo de manutenção na categoria 'equipamento';
-- diesel R$ 7,49 desde 11/11 (o R$ 7,30 da migração 13 foi equívoco); melosa CCB-003 com 4.000 l.
-- Aprovada pelo Nilo e aplicada no Supabase em 03/12/2026 (migração 14_equip_consumo_alertas_melosa).

begin;

-- ============ 0. Correção do preço do diesel (POLO) ============
update public.diesel_precos
   set preco_litro = 7.49, fonte = 'Corrigido em 03/12/2026: R$ 7,30 foi equívoco (Nilo)'
 where obra_id = '511be297-4961-4e46-83d2-1e11a23c2371' and preco_litro = 7.30;
update public.abastecimentos
   set preco_litro = 7.49
 where obra_id = '511be297-4961-4e46-83d2-1e11a23c2371' and preco_litro = 7.30;

-- ============ 1. Configuração por obra (limites das regras e melosa) ============
create table public.equip_config (
  obra_id uuid primary key references public.obras(id) on delete cascade,
  melosa_equipamento_id uuid references public.equipamentos(id) on delete set null,
  melosa_capacidade_l numeric check (melosa_capacidade_l > 0),
  melosa_horario time,                                   -- horário de preferência (antes do turno); vazio = [a preencher]
  margem_preventiva_h numeric not null default 50,
  desvio_media_pct numeric not null default 20,          -- ± % sobre a média móvel de 5 intervalos
  dif_diesel_rdo_pct numeric not null default 5,
  dias_sem_abastecimento int not null default 3,
  salto_horimetro_h_dia numeric not null default 24,
  km_l_max_plausivel numeric not null default 10,      -- acima disso o intervalo é tratado como odômetro suspeito
  atualizado_em timestamptz not null default now()
);

-- ============ 2. Faixa de consumo por tipo ============
create table public.equip_faixa_consumo (
  obra_id uuid not null references public.obras(id) on delete cascade,
  tipo text not null,                                    -- igual a equipamentos.tipo
  unidade text not null check (unidade in ('l/h', 'km/l')),
  minimo numeric check (minimo >= 0),
  maximo numeric check (maximo >= 0),
  origem text,
  atualizado_em timestamptz not null default now(),
  primary key (obra_id, tipo),
  check (minimo is null or maximo is null or minimo <= maximo)
);

-- ============ 3. Programação da melosa ============
create table public.melosa_programacao (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  data date not null,
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  frente text,
  ordem int,
  horario time,
  litros_previstos numeric check (litros_previstos >= 0),
  observacao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (obra_id, data, equipamento_id)
);
create index melosa_programacao_obra_data on public.melosa_programacao (obra_id, data);

-- ============ 4. Manutenção: aberta/fechada e custo ============
alter table public.manutencoes
  add column status text not null default 'fechada' check (status in ('aberta', 'fechada')),
  add column fechada_em date,
  add column servico_executado text,
  add column custo_id uuid references public.custos(id) on delete set null;
create index manutencoes_abertas on public.manutencoes (obra_id, equipamento_id) where status = 'aberta';

-- Fecha a manutenção e lança o custo em custos (categoria 'equipamento'). security invoker: vale a RLS de quem chama.
create or replace function public.fechar_manutencao(p_id uuid, p_servico text, p_dias numeric, p_custo numeric, p_data date default current_date)
returns uuid language plpgsql security invoker set search_path = public as $$
declare m record; c uuid;
begin
  select mt.*, e.prefixo into m from manutencoes mt join equipamentos e on e.id = mt.equipamento_id where mt.id = p_id;
  if not found then raise exception 'Manutenção não encontrada'; end if;
  if m.status = 'fechada' then raise exception 'Manutenção já fechada'; end if;
  if coalesce(p_custo, 0) > 0 then
    insert into custos (obra_id, data, categoria, subcategoria, descricao, valor)
    values (m.obra_id, p_data, 'equipamento', 'Manutenção ' || m.tipo, m.prefixo || ' – ' || coalesce(p_servico, m.descricao), p_custo)
    returning id into c;
  end if;
  update manutencoes set status = 'fechada', fechada_em = p_data, servico_executado = p_servico,
         dias_parado = p_dias, custo_id = c where id = p_id;
  return c;
end $$;

-- ============ 5. RLS e auditoria ============
alter table public.equip_config enable row level security;
alter table public.equip_faixa_consumo enable row level security;
alter table public.melosa_programacao enable row level security;

create policy equip_config_sel on public.equip_config for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy equip_config_ins on public.equip_config for insert with check (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create policy equip_config_upd on public.equip_config for update using (tem_perfil(obra_id, '{admin,gestor}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor}'::text[]));

create policy equip_faixa_sel on public.equip_faixa_consumo for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy equip_faixa_ins on public.equip_faixa_consumo for insert with check (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create policy equip_faixa_upd on public.equip_faixa_consumo for update using (tem_perfil(obra_id, '{admin,gestor}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor}'::text[]));
create policy equip_faixa_del on public.equip_faixa_consumo for delete using (tem_perfil(obra_id, '{admin,gestor}'::text[]));

create policy melosa_prog_sel on public.melosa_programacao for select using (tem_perfil(obra_id, '{admin,gestor,auxiliar,apontador,almoxarife}'::text[]));
create policy melosa_prog_ins on public.melosa_programacao for insert with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[]));
create policy melosa_prog_upd on public.melosa_programacao for update using (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[])) with check (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[]));
create policy melosa_prog_del on public.melosa_programacao for delete using (tem_perfil(obra_id, '{admin,gestor,auxiliar,almoxarife}'::text[]));

create trigger audita_equip_config after insert or update or delete on public.equip_config for each row execute function audita();
create trigger audita_equip_faixa_consumo after insert or update or delete on public.equip_faixa_consumo for each row execute function audita();
create trigger audita_melosa_programacao after insert or update or delete on public.melosa_programacao for each row execute function audita();
create trigger audita_manutencoes after insert or update or delete on public.manutencoes for each row execute function audita();

-- ============ 6. Views ============
-- 6.1 Consumo por intervalo entre abastecimentos.
-- Litros = soma desde a leitura anterior válida (exclusive) até a atual (inclusive); com abastecimentos consecutivos
-- é igual a "litros do atual ÷ (horímetro atual − anterior)".
create or replace view public.vw_equip_consumo with (security_invoker = on) as
with base as (
  select a.id, a.obra_id, a.equipamento_id, a.data, a.hora, a.criado_em, a.litros, a.horimetro, a.odometro,
         sum(a.litros) over (partition by a.equipamento_id order by a.data, a.hora nulls first, a.criado_em, a.id rows unbounded preceding) as acum,
         count(a.horimetro) over (partition by a.equipamento_id) > 0 as usa_horimetro,
         count(a.odometro)  over (partition by a.equipamento_id) > 0 as usa_odometro
  from public.abastecimentos a
  where a.combustivel in ('diesel_s10', 'diesel_s500')
), h as (
  select id, lag(horimetro) over w as hant, lag(acum) over w as acum_h, lag(data) over w as dant_h
  from base where horimetro is not null
  window w as (partition by equipamento_id order by data, hora nulls first, criado_em, id)
), o as (
  select id, lag(odometro) over w as oant, lag(acum) over w as acum_o
  from base where odometro is not null
  window w as (partition by equipamento_id order by data, hora nulls first, criado_em, id)
), x as (
  select b.*, e.prefixo, e.tipo, e.status, h.hant, o.oant,
         coalesce(c.salto_horimetro_h_dia, 24) as salto_lim,
         b.odometro > o.oant and (b.odometro - o.oant) / nullif(b.acum - o.acum_o, 0) > coalesce(c.km_l_max_plausivel, 10) as odo_suspeito,
         b.horimetro < h.hant as hor_volta,
         b.odometro < o.oant as odo_volta,
         b.horimetro - h.hant > coalesce(c.salto_horimetro_h_dia, 24) * greatest(b.data - h.dant_h, 1) as hor_salto,
         b.horimetro is null and b.usa_horimetro as sem_horimetro,
         b.odometro is null and b.usa_odometro as sem_odometro,
         case when b.horimetro > h.hant and b.horimetro - h.hant <= coalesce(c.salto_horimetro_h_dia, 24) * greatest(b.data - h.dant_h, 1)
              then b.horimetro - h.hant end as dh,
         case when b.horimetro > h.hant and b.horimetro - h.hant <= coalesce(c.salto_horimetro_h_dia, 24) * greatest(b.data - h.dant_h, 1)
              then b.acum - h.acum_h end as litros_h,
         case when b.odometro > o.oant and (b.odometro - o.oant) / nullif(b.acum - o.acum_o, 0) <= coalesce(c.km_l_max_plausivel, 10)
              then b.odometro - o.oant end as dkm,
         case when b.odometro > o.oant and (b.odometro - o.oant) / nullif(b.acum - o.acum_o, 0) <= coalesce(c.km_l_max_plausivel, 10)
              then b.acum - o.acum_o end as litros_o
  from base b
  join public.equipamentos e on e.id = b.equipamento_id
  left join public.equip_config c on c.obra_id = b.obra_id
  left join h on h.id = b.id
  left join o on o.id = b.id
), y as (
  select x.*,
         round(litros_h / nullif(dh, 0), 2) as lh,
         round(dkm / nullif(litros_o, 0), 2) as kml
  from x
), v as (
  select id,
         coalesce(lh, kml) as consumo,
         avg(coalesce(lh, kml)) over w5 as mm5,
         avg(coalesce(lh, kml)) over w5a as mm5_ant,
         count(*) over w5a as n_ant
  from y where coalesce(lh, kml) is not null
  window w5 as (partition by equipamento_id order by data, hora nulls first, criado_em, id rows between 4 preceding and current row),
         w5a as (partition by equipamento_id order by data, hora nulls first, criado_em, id rows between 5 preceding and 1 preceding)
)
select y.id, y.obra_id, y.equipamento_id, y.prefixo, y.tipo, y.status, y.data, y.hora, y.litros, y.horimetro, y.odometro,
       y.hant, y.oant, y.dh, y.dkm, y.litros_h, y.litros_o, y.lh, y.kml,
       case when y.lh is not null then 'l/h' when y.kml is not null then 'km/l' end as unidade,
       v.consumo, round(v.mm5, 2) as mm5, round(v.mm5_ant, 2) as mm5_ant, coalesce(v.n_ant, 0) as n_ant,
       f.minimo as faixa_min, f.maximo as faixa_max,
       y.hor_volta, y.odo_volta, y.odo_suspeito, y.hor_salto, y.sem_horimetro, y.sem_odometro
from y
left join v on v.id = y.id
left join public.equip_faixa_consumo f on f.obra_id = y.obra_id and f.tipo = y.tipo
  and f.unidade = case when y.lh is not null then 'l/h' else 'km/l' end;

-- 6.2 Resumo de consumo por equipamento (última média móvel, mês corrente e desde a mobilização, ponderadas por litros)
create or replace view public.vw_equip_consumo_resumo with (security_invoker = on) as
with u as (
  select distinct on (equipamento_id) equipamento_id, consumo as ultimo, mm5, unidade, data as data_ultimo
  from public.vw_equip_consumo where consumo is not null
  order by equipamento_id, data desc, hora desc nulls last, id desc
)
select e.id as equipamento_id, e.obra_id, e.prefixo, e.tipo, e.status,
       u.unidade, u.ultimo, u.mm5, u.data_ultimo,
       coalesce(round(sum(c.litros_h) filter (where c.lh is not null and date_trunc('month', c.data) = date_trunc('month', current_date))
                / nullif(sum(c.dh) filter (where c.lh is not null and date_trunc('month', c.data) = date_trunc('month', current_date)), 0), 2),
                round(sum(c.dkm) filter (where c.kml is not null and date_trunc('month', c.data) = date_trunc('month', current_date))
                / nullif(sum(c.litros_o) filter (where c.kml is not null and date_trunc('month', c.data) = date_trunc('month', current_date)), 0), 2)) as media_mes,
       coalesce(round(sum(c.litros_h) filter (where c.lh is not null) / nullif(sum(c.dh) filter (where c.lh is not null), 0), 2),
                round(sum(c.dkm) filter (where c.kml is not null) / nullif(sum(c.litros_o) filter (where c.kml is not null), 0), 2)) as media_total,
       count(c.consumo) as n_intervalos,
       f.minimo as faixa_min, f.maximo as faixa_max
from public.equipamentos e
left join u on u.equipamento_id = e.id
left join public.vw_equip_consumo c on c.equipamento_id = e.id
left join public.equip_faixa_consumo f on f.obra_id = e.obra_id and f.tipo = e.tipo and f.unidade = u.unidade
group by e.id, e.obra_id, e.prefixo, e.tipo, e.status, u.unidade, u.ultimo, u.mm5, u.data_ultimo, f.minimo, f.maximo;

-- 6.3 Alertas (gravidade: critico | atencao | informativo)
create or replace view public.vw_equip_alertas with (security_invoker = on) as
with cfg as (
  select o.id as obra_id,
         coalesce(c.margem_preventiva_h, 50) as margem, coalesce(c.desvio_media_pct, 20) as desvio,
         coalesce(c.dif_diesel_rdo_pct, 5) as dif, coalesce(c.dias_sem_abastecimento, 3) as dias_sem,
         c.melosa_capacidade_l as cap
  from public.obras o left join public.equip_config c on c.obra_id = o.id
), ult_hor as (
  select distinct on (equipamento_id) equipamento_id, horimetro, data
  from public.abastecimentos where horimetro is not null
  order by equipamento_id, data desc, hora desc nulls last, criado_em desc
), c30 as (
  select * from public.vw_equip_consumo where data >= current_date - 30
)
-- consumo fora da faixa
select c.obra_id, 'atencao'::text as gravidade, 'consumo_faixa'::text as regra, c.equipamento_id, c.prefixo, c.data,
       format('Consumo %s %s fora da faixa %s–%s', c.consumo, c.unidade, coalesce(c.faixa_min::text, '…'), coalesce(c.faixa_max::text, '…')) as detalhe,
       c.consumo as valor, 'consumo'::text as tela
from c30 c where c.consumo is not null and (c.consumo < c.faixa_min or c.consumo > c.faixa_max)
union all
-- desvio da média móvel do próprio equipamento (mín. 3 intervalos anteriores)
select c.obra_id, 'atencao', 'consumo_desvio', c.equipamento_id, c.prefixo, c.data,
       format('Consumo %s %s, %s%% da média móvel (%s)', c.consumo, c.unidade, round(100 * (c.consumo / c.mm5_ant - 1)), c.mm5_ant),
       c.consumo, 'consumo'
from c30 c join cfg on cfg.obra_id = c.obra_id
where c.consumo is not null and c.n_ant >= 3 and abs(c.consumo / nullif(c.mm5_ant, 0) - 1) * 100 > cfg.desvio
union all
-- horímetro / odômetro inconsistente
select c.obra_id, case when c.hor_volta or c.odo_volta then 'critico' else 'atencao' end, 'leitura_inconsistente', c.equipamento_id, c.prefixo, c.data,
       concat_ws('; ',
         case when c.hor_volta then format('Horímetro voltou: %s → %s', c.hant, c.horimetro) end,
         case when c.hor_salto then format('Salto de horímetro: %s → %s', c.hant, c.horimetro) end,
         case when c.odo_volta then format('Odômetro voltou: %s → %s', c.oant, c.odometro) end,
         case when c.odo_suspeito then format('Odômetro suspeito: %s → %s (km/l fora do plausível)', c.oant, c.odometro) end,
         case when c.sem_horimetro then 'Abastecimento sem horímetro' end,
         case when c.sem_odometro then 'Abastecimento sem odômetro' end),
       null::numeric, 'historico'
from c30 c where c.hor_volta or c.hor_salto or c.odo_volta or c.odo_suspeito or c.sem_horimetro or c.sem_odometro
union all
-- preventiva
select e.obra_id,
       case when e.proxima_manutencao_horimetro is null then 'informativo'
            when coalesce(uh.horimetro, e.horimetro_atual) >= e.proxima_manutencao_horimetro then 'critico' else 'atencao' end,
       case when e.proxima_manutencao_horimetro is null then 'preventiva_sem_cadastro' else 'preventiva' end,
       e.id, e.prefixo, coalesce(uh.data, current_date),
       case when e.proxima_manutencao_horimetro is null then 'Horímetro da próxima preventiva [a preencher]'
            else format('Horímetro %s; preventiva em %s h', coalesce(uh.horimetro, e.horimetro_atual), e.proxima_manutencao_horimetro) end,
       coalesce(uh.horimetro, e.horimetro_atual), 'frota'
from public.equipamentos e join cfg on cfg.obra_id = e.obra_id
left join ult_hor uh on uh.equipamento_id = e.id
where e.status <> 'desmobilizado'
  and (uh.horimetro is not null or e.horimetro_atual is not null)
  and (e.proxima_manutencao_horimetro is null
       or coalesce(uh.horimetro, e.horimetro_atual) >= e.proxima_manutencao_horimetro - cfg.margem)
union all
-- operando sem abastecimento há mais de N dias
select e.obra_id, 'atencao', 'sem_abastecimento', e.id, e.prefixo, current_date,
       coalesce(format('Último abastecimento em %s', to_char(max(a.data), 'DD/MM/YYYY')), 'Nenhum abastecimento lançado'),
       (current_date - max(a.data))::numeric, 'abastecimento'
from public.equipamentos e join cfg on cfg.obra_id = e.obra_id
left join public.abastecimentos a on a.equipamento_id = e.id
where e.status = 'operando'
group by e.obra_id, e.id, e.prefixo, cfg.dias_sem
having max(a.data) is null or current_date - max(a.data) > cfg.dias_sem
union all
-- operando sem lançamento no último RDO da obra
select e.obra_id, 'informativo', 'sem_rdo', e.id, e.prefixo, r.data,
       format('Sem lançamento no RDO de %s', to_char(r.data, 'DD/MM/YYYY')), null::numeric, 'rdo'
from public.equipamentos e
join lateral (select id, data from public.rdo where obra_id = e.obra_id order by data desc limit 1) r on true
where e.status = 'operando'
  and not exists (select 1 from public.rdo_equipamentos re where re.rdo_id = r.id and re.equipamento_id = e.id)
union all
-- diesel RDO × ficha de abastecimento (conferência de digitação)
select z.obra_id, 'informativo', 'diesel_rdo_ficha', z.equipamento_id, e.prefixo, z.data,
       format('RDO %s l × ficha %s l', coalesce(z.rdo_l, 0), coalesce(z.ficha_l, 0)),
       coalesce(z.rdo_l, 0) - coalesce(z.ficha_l, 0), 'abastecimento'
from (
  select coalesce(r.obra_id, f.obra_id) as obra_id, coalesce(r.equipamento_id, f.equipamento_id) as equipamento_id,
         coalesce(r.data, f.data) as data, r.l as rdo_l, f.l as ficha_l
  from (select re.obra_id, re.equipamento_id, rd.data, sum(re.diesel_litros) as l
        from public.rdo_equipamentos re join public.rdo rd on rd.id = re.rdo_id
        where re.diesel_litros > 0 and rd.data >= current_date - 30 group by 1, 2, 3) r
  full join (select obra_id, equipamento_id, data, sum(litros) as l from public.abastecimentos
             where data >= current_date - 30 group by 1, 2, 3) f
    on f.equipamento_id = r.equipamento_id and f.data = r.data
) z
join public.equipamentos e on e.id = z.equipamento_id
join cfg on cfg.obra_id = z.obra_id
where abs(coalesce(z.rdo_l, 0) - coalesce(z.ficha_l, 0)) > cfg.dif / 100.0 * greatest(coalesce(z.ficha_l, 0), coalesce(z.rdo_l, 0))
union all
-- melosa programada além da capacidade
select p.obra_id, 'critico', 'melosa_capacidade', cfg_m.melosa_equipamento_id, null::text, p.data,
       format('Programado %s l × capacidade %s l: prever reabastecimento da melosa', sum(p.litros_previstos), cfg.cap),
       sum(p.litros_previstos), 'melosa'
from public.melosa_programacao p
join cfg on cfg.obra_id = p.obra_id
join public.equip_config cfg_m on cfg_m.obra_id = p.obra_id
where p.data >= current_date and cfg.cap is not null
group by p.obra_id, cfg_m.melosa_equipamento_id, p.data, cfg.cap
having sum(p.litros_previstos) > cfg.cap
union all
-- capacidade da melosa não cadastrada
select o.id, 'informativo', 'melosa_sem_capacidade', null::uuid, null::text, current_date,
       'Capacidade da melosa [a preencher]', null::numeric, 'melosa'
from public.obras o
where exists (select 1 from public.equipamentos e where e.obra_id = o.id and e.tipo = 'Melosa' and e.status <> 'desmobilizado')
  and not exists (select 1 from public.equip_config c where c.obra_id = o.id and c.melosa_capacidade_l is not null);

-- 6.4 Situação calculada (cor da cena 3D e cartões): ok | atencao | parado | desmobilizado
create or replace view public.vw_equip_situacao with (security_invoker = on) as
select e.id as equipamento_id, e.obra_id, e.prefixo, e.descricao, e.tipo, e.propriedade, e.status,
       coalesce(uh.horimetro, e.horimetro_atual) as horimetro, uo.odometro, ua.data as ultimo_abastecimento,
       coalesce(al.criticos, 0) as alertas_criticos, coalesce(al.atencao, 0) as alertas_atencao,
       coalesce(mt.abertas, 0) as manutencoes_abertas,
       case when e.status = 'desmobilizado' then 'desmobilizado'
            when e.status in ('parado', 'manutencao') or coalesce(al.criticos, 0) > 0 then 'parado'
            when coalesce(al.atencao, 0) > 0 or coalesce(mt.abertas, 0) > 0 then 'atencao'
            else 'ok' end as situacao
from public.equipamentos e
left join lateral (select horimetro, data from public.abastecimentos a where a.equipamento_id = e.id and a.horimetro is not null
                   order by data desc, hora desc nulls last, criado_em desc limit 1) uh on true
left join lateral (select odometro from public.abastecimentos a where a.equipamento_id = e.id and a.odometro is not null
                   order by data desc, hora desc nulls last, criado_em desc limit 1) uo on true
left join lateral (select max(data) as data from public.abastecimentos a where a.equipamento_id = e.id) ua on true
left join lateral (select count(*) filter (where gravidade = 'critico') as criticos, count(*) filter (where gravidade = 'atencao') as atencao
                   from public.vw_equip_alertas x where x.equipamento_id = e.id) al on true
left join lateral (select count(*) as abertas from public.manutencoes m where m.equipamento_id = e.id and m.status = 'aberta') mt on true;

-- 6.5 Previsão da melosa: média diária dos últimos 7 dias trabalhados (dias com o prefixo no RDO)
create or replace view public.vw_melosa_previsao with (security_invoker = on) as
with dias as (
  select re.equipamento_id, rd.data, dense_rank() over (partition by re.equipamento_id order by rd.data desc) as rk
  from public.rdo_equipamentos re join public.rdo rd on rd.id = re.rdo_id
  group by re.equipamento_id, rd.data
), j as (
  select equipamento_id, min(data) as ini, max(data) as fim, count(*) as n_dias
  from dias where rk <= 7 group by equipamento_id
)
select e.id as equipamento_id, e.obra_id, e.prefixo, e.descricao, e.tipo, j.n_dias, j.ini, j.fim,
       round((select sum(a.litros) from public.abastecimentos a
              where a.equipamento_id = e.id and a.data between j.ini and j.fim) / nullif(j.n_dias, 0), 0) as litros_dia,
       (select p.frente from public.melosa_programacao p where p.equipamento_id = e.id and p.frente is not null
        order by p.data desc limit 1) as ultima_frente
from public.equipamentos e
left join j on j.equipamento_id = e.id
where e.status = 'operando';

-- 6.6 Programado × realizado
create or replace view public.vw_melosa_prog_real with (security_invoker = on) as
select coalesce(p.obra_id, a.obra_id) as obra_id, coalesce(p.data, a.data) as data,
       coalesce(p.equipamento_id, a.equipamento_id) as equipamento_id, e.prefixo,
       p.frente, p.ordem, p.litros_previstos, a.litros as litros_realizados,
       case when p.id is null then 'nao_programado'
            when a.litros is null then 'nao_atendido'
            when p.litros_previstos > 0 and abs(a.litros / p.litros_previstos - 1) > 0.2 then 'fora_previsto'
            else 'ok' end as situacao
from public.melosa_programacao p
full join (select obra_id, data, equipamento_id, sum(litros) as litros from public.abastecimentos group by 1, 2, 3) a
  on a.equipamento_id = p.equipamento_id and a.data = p.data
join public.equipamentos e on e.id = coalesce(p.equipamento_id, a.equipamento_id)
where coalesce(p.data, a.data) >= (select min(data) from public.melosa_programacao);

-- ============ 7. Dados iniciais da POLO ============
insert into public.equip_config (obra_id, melosa_equipamento_id, melosa_capacidade_l)
select '511be297-4961-4e46-83d2-1e11a23c2371', id, 4000 from public.equipamentos
 where obra_id = '511be297-4961-4e46-83d2-1e11a23c2371' and prefixo = 'CCB-003';

-- Faixas: mediana real da POLO (11/11 a 01/12/2026) ± 25 %. Revisar com 60 dias de dados.
insert into public.equip_faixa_consumo (obra_id, tipo, unidade, minimo, maximo, origem) values
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Escavadeira',             'l/h',  13.5, 22.5, 'POLO 11/11–01/12/26: mediana 17,9 l/h ±25% (9 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Motoniveladora (patrol)', 'l/h',  15.5, 26.0, 'POLO 11/11–01/12/26: mediana 20,8 l/h ±25% (9 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Rolo compactador',        'l/h',  13.0, 21.5, 'POLO 11/11–01/12/26: mediana 17,3 l/h ±25% (12 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Trator de esteira',       'l/h',  14.5, 24.5, 'POLO 11/11–01/12/26: mediana 19,7 l/h ±25% (3 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Trator de pneus',         'l/h',   4.0,  7.0, 'POLO 11/11–01/12/26: mediana 5,4 l/h ±25% (3 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Caminhão caçamba',        'km/l',  2.4,  4.0, 'POLO 11/11–01/12/26: mediana 3,22 km/l ±25% (26 intervalos; 5 descartados por odômetro suspeito)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Caminhão-pipa',           'km/l',  2.2,  3.6, 'POLO 11/11–01/12/26: mediana 2,91 km/l ±25% (4 intervalos)'),
 ('511be297-4961-4e46-83d2-1e11a23c2371', 'Melosa',                  'km/l',  2.6,  4.4, 'POLO 11/11–01/12/26: mediana 3,50 km/l ±25% (3 intervalos)');

commit;
