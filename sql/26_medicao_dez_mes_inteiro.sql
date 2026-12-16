-- 16/12/2026: regra do Nilo – equipamento por tempo = mês inteiro − dias parados.
-- Medições de dez (01–31/12) recalculadas até 16/12: pagos = 16 − parados; qtd = pagos ÷ 31.
-- Parados 01–08/12 = 8 − dias pagos da planilha parcial (ESH 0,5; MTN 1; HILUX 2; pipas 0,5; GER-CANTEIRO 2). CCA/CCB 0.
with x as (
 select m.id, m.valor_unitario vu, m.desconto_diesel d, m.outros_descontos o,
  case when e.prefixo in ('CCA-008','CCB-003') then 0 else 8 - (m.dias_trabalhados + m.dias_disposicao) end as par,
  split_part(m.observacao, ' · PARCIAL', 1) obs0
 from equip_medicoes m join equipamentos e on e.id=m.equipamento_id left join contratos k on k.id=m.contrato_id
 where m.periodo_ini='2026-12-01' and m.periodo_fim='2026-12-31' and coalesce(k.modalidade,'mes')='mes'
), y as (select *, 16 - par pag, round((16 - par)/31.0, 4) qt from x)
update equip_medicoes m set dias_parado=y.par, dias_trabalhados=y.pag, dias_disposicao=0, quantidade=y.qt,
 valor_bruto=round(y.qt*y.vu,2), valor_liquido=round(y.qt*y.vu,2)-y.d-y.o,
 observacao=y.obs0||' · Mês inteiro − parados (regra 16/12), contado até 16/12; parados 01–08/12 da planilha'
from y where m.id=y.id;
