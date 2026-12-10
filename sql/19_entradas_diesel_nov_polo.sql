-- 10/12/2026: entradas de diesel do comboio CCB-003 (POLO) em novembro, do controle de abastecimentos validado em 09/12 (pedido do Nilo)
with o as (select id from obras where codigo='POLO'), cb as (select id from equipamentos where prefixo='CCB-003' and obra_id=(select id from o)),
v(d,forn,doc,l,p) as (values
('2026-11-11'::date,'Estoque inicial do comboio','Ficha 11/11',3000,null::numeric),
('2026-11-16','Posto Frei Damião 3','Vale 49129',1000,7.49),('2026-11-17','Posto do canteiro – Patos/PB','Nota 17/11',3857,6.76),
('2026-11-20','Posto Frei Damião 3','Vale 49668',2000,7.49),('2026-11-23','Posto Frei Damião 3','Vale 49944',1500,7.49),
('2026-11-25','Posto Frei Damião 3','Vale 50192',1500,7.49),('2026-11-26','Posto do canteiro – Patos/PB','Nota 26/11',4000,7.29),
('2026-11-28','Posto Frei Damião 3','Vale 50587',2000,7.49),('2026-11-30','Posto Frei Damião 3','Vale 50695',1500,7.49))
insert into diesel_entradas (obra_id,data,fornecedor,nota_fiscal,litros,preco_litro,destino_equipamento_id,observacao)
select (select id from o), v.d, v.forn, v.doc, v.l, v.p, (select id from cb), 'Controle de abastecimentos validado em 09/12/2026'
from v where not exists (select 1 from diesel_entradas x where x.obra_id=(select id from o) and x.data=v.d and x.nota_fiscal=v.doc);
