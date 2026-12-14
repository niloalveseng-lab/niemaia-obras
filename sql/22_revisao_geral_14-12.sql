-- 22 – Revisão geral dos dados (14/12/2026, pedido do Nilo). Executado via execute_sql.
-- 1) RUAS: serviços de CBUQ dos RDOs 002–005 estavam sem item ou ligados a itens inativos (orçamento preliminar, sem preço).
--    Religados ao item ativo 02.540.02 (CBUQ, R$ 234,77/t). O trigger rdo_memoria refez a memória: 811,6 t = R$ 190.539,33.
update rdo_servicos s set orcamento_item_id=(select id from orcamento_itens where obra_id='d8dff0ce-4e60-4c99-99d7-49c7b96fd1e7' and codigo='02.540.02' and ativo)
from rdo r where r.id=s.rdo_id and r.obra_id='d8dff0ce-4e60-4c99-99d7-49c7b96fd1e7' and s.servico ilike '%CBUQ%' and s.orcamento_item_id is null;
with m(old_id, cod) as (values ('fbf823fd-5de4-4073-9472-0f279a3624ed'::uuid,'02.540.02'),('2e3f4a2f-12b3-4862-b557-67bfe7c38d5d','02.540.02'),('6140eecc-d49f-4805-87ad-d676c04bb0fe','02.540.02'),('9f679eeb-b8c7-4ad6-8c3d-29f1d9b43cf6','02.540.02'),('08286543-f881-4f6d-a97e-baf1ee8c2688','02.400.01'),('990d3498-4714-4c48-b199-d4d0e0ce2aa6','02.300.00'),('3f013a90-efa8-408c-a3db-75706d3c8d55','02.200.05'),('04e71f35-a246-4d2d-9c38-ddb2120fc715','04.910.03'),('75a1b2b1-e2c5-40ef-8bcb-e2ca20098db2','06.100.00'))
update rdo_servicos s set orcamento_item_id=(select id from orcamento_itens i where i.obra_id='d8dff0ce-4e60-4c99-99d7-49c7b96fd1e7' and i.ativo and i.codigo=m.cod)
from m where s.orcamento_item_id=m.old_id;
-- 2) RUAS 08/12: diesel do RDO 001 (533 l) não estava em abastecimentos.
insert into abastecimentos (obra_id, data, equipamento_id, combustivel, litros, preco_litro, origem, documento, observacao)
select r.obra_id, r.data, re.equipamento_id, 'diesel_s10', re.diesel_litros, 7.49, 'Comboio CCB-003 (PGC8J74)', 'Ficha equipe do asfalto 08/12', 'Lançado a partir do RDO RUAS 001 (revisão geral 14/12)'
from rdo r join rdo_equipamentos re on re.rdo_id=r.id where r.obra_id='d8dff0ce-4e60-4c99-99d7-49c7b96fd1e7' and r.data='2026-12-08' and re.diesel_litros>0
and not exists (select 1 from abastecimentos a where a.obra_id=r.obra_id and a.data=r.data and a.equipamento_id=re.equipamento_id);
