-- 20 – Centro de custo USINA (separado das obras). Pedido do Nilo em 11/12/2026.
-- O site trata como centro de custo toda "obra" de codigo 'USINA' (ou iniciado por 'CC-'):
-- fica fora da visão GERAL das obras e aparece no seletor como "Centro de custo".
insert into public.obras (codigo, nome, municipio, contratante, status, observacoes)
values ('USINA', 'Usina de asfalto UAQ-02 (centro de custo)', null, 'NIEMAIA (interno)', 'em_andamento',
        'Centro de custo interno, separado das obras. Recebe equipamentos, diesel e custos da usina de asfalto UAQ-02. '
        || 'Local a confirmar: posto lança como "Usina de Asfalto - Aparecida/PB"; ficha do comboio diz "Usina e asfalto (Patos/PB)".')
on conflict (codigo) do nothing;

-- acesso: os mesmos gestores das obras (admins já veem tudo)
insert into public.usuarios_obras (user_id, obra_id, perfil)
select distinct uo.user_id, (select id from public.obras where codigo='USINA'), 'gestor'
from public.usuarios_obras uo where uo.perfil = 'gestor'
on conflict do nothing;

-- equipamentos da usina saem do POLO (GER-CANTEIRO = gerador do canteiro da usina: 850 l de 03 e 05/12 fecham com ele)
with u as (select id from public.obras where codigo='USINA'),
     eq as (select id from public.equipamentos
            where obra_id = (select id from public.obras where codigo='POLO')
              and prefixo in ('UAQ-02','GER-USINA','PCA-006','CALDEIRA','GER-CANTEIRO'))
, a as (update public.abastecimentos set obra_id = (select id from u) where equipamento_id in (select id from eq) returning 1)
, m as (update public.equip_medicoes set obra_id = (select id from u) where equipamento_id in (select id from eq) returning 1)
update public.equipamentos set obra_id = (select id from u) where id in (select id from eq);

-- o trigger obra_checklist cria os documentos SEPLAN; para centro de custo não se aplicam
update public.documentos_obra set status = 'nao_se_aplica' where obra_id = (select id from public.obras where codigo='USINA');
