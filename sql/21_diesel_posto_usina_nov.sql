-- 21 – USINA: abastecimentos do posto Frei Damião 3 no CC "Usina de Asfalto - Aparecida/PB", nov/2026
-- Fonte: Controle de Abastecimentos - Novembro.2026 - VALIDADO.xlsx (aba Lançamentos). 15 linhas = 7.137,709 l / R$ 53.325,29.
-- Autorizado pelo Nilo em 12/12/2026. litros numeric(,1) e preço (,3): gasolina ajustada; total no site R$ 53.325,28 (1 centavo de arredondamento).
insert into public.equipamentos (obra_id, prefixo, descricao, tipo, placa, propriedade, status, observacao)
select (select id from public.obras where codigo='USINA'), x.p, x.d, x.t, x.pl, 'proprio', 'operando', x.o
from (values
  ('TAMBOR-USINA', 'Tambores de diesel da usina (abastecimento no posto)', 'Tanque/tambor', null, 'Recebe o diesel lançado no posto como TAMBOR e as cargas do comboio CCB-003 no CC Usina'),
  ('RQL2E13', 'Caminhão basculante RQL2E13', 'Caminhão basculante', 'RQL2E13', 'Propriedade a confirmar (lançado no CC Usina do posto)'),
  ('SKW2D87', 'Veículo leve (Polo) SKW2D87', 'Veículo leve', 'SKW2D87', 'Propriedade a confirmar (lançado no CC Usina do posto)')
) x(p, d, t, pl, o)
on conflict (prefixo) do nothing;

insert into public.abastecimentos (obra_id, data, equipamento_id, combustivel, litros, preco_litro, origem, documento, responsavel, observacao)
select (select id from public.obras where codigo='USINA'), x.dt::date, (select id from public.equipamentos where prefixo = x.eq),
       x.c, x.l, x.pr, 'Posto Frei Damião 3 – CC Usina', 'Vale ' || x.v, x.r, x.o
from (values
  ('2026-11-03','47511','TAMBOR-USINA','diesel_s10',500,7.49,'Francisco Moura',null),
  ('2026-11-03','47540','TAMBOR-USINA','diesel_s10',500,7.49,'Moacir Lopes',null),
  ('2026-11-04','47738','TAMBOR-USINA','diesel_s10',500,7.49,'Francisco Moura','Relatório do posto emite em 03/11; controle lança 04/11'),
  ('2026-11-05','47925','TAMBOR-USINA','diesel_s10',500,7.49,'Moacir Lopes',null),
  ('2026-11-06','48009','TAMBOR-USINA','diesel_s10',800,7.49,'Paulo Batista',null),
  ('2026-11-07','48097','RQL2E13','diesel_s10',153,7.49,'Manoel Francisco',null),
  ('2026-11-07','48097','RQL2E13','arla32',20,4.75,'Manoel Francisco',null),
  ('2026-11-07','48104','TAMBOR-USINA','diesel_s10',500,7.49,'Moacir Lopes',null),
  ('2026-11-09','48304','TAMBOR-USINA','diesel_s10',500,7.49,'Francisco Moura',null),
  ('2026-11-11','48593','TAMBOR-USINA','diesel_s10',800,7.49,'João Neildo','Carga levada pelo comboio CCB-003 (PGC8J74); fora do ciclo do comboio do POLO'),
  ('2026-11-13','48884','TAMBOR-USINA','diesel_s10',1000,7.49,'João Neildo','Carga levada pelo comboio CCB-003 (PGC8J74); fora do ciclo do comboio do POLO'),
  ('2026-11-17','49311','SKW2D87','gasolina',27.9,6.283,'Felipe Maia','Valor do vale R$ 175,30'),
  ('2026-11-19','49595','TAMBOR-USINA','diesel_s10',600,7.49,'João Neildo','Carga levada pelo comboio CCB-003 (PGC8J74); fora do ciclo do comboio do POLO'),
  ('2026-11-26','50342','SKW2D87','gasolina',36.8,6.196,'Felipe Maia','Valor do vale R$ 228,02 (sistema guarda 36,8 l × 6,196 = 228,01)'),
  ('2026-11-28','50625','TAMBOR-USINA','diesel_s10',700,7.49,'João Neildo','Carga levada pelo comboio CCB-003 (PGC8J74); fora do ciclo do comboio do POLO')
) x(dt, v, eq, c, l, pr, r, o);
