-- 15 – Auditoria 04/12/2026: funções SECURITY DEFINER, leitura de perfis, políticas e índices duplicados

-- 1) Funções SECURITY DEFINER do schema public: ninguém sem login executa; funções de gatilho ninguém chama pela API
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as gatilho
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.gatilho then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated, service_role', f.sig);
    end if;
  end loop;
end $$;

-- 2) Perfis: cada um vê o próprio, o admin vê todos, e quem divide obra vê os colegas (nome em RDO, aprovações)
create or replace function public.compartilha_obra(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios_obras a join public.usuarios_obras b on b.obra_id = a.obra_id
                  where a.user_id = (select auth.uid()) and b.user_id = p_user)
$$;
revoke execute on function public.compartilha_obra(uuid) from public, anon;
grant execute on function public.compartilha_obra(uuid) to authenticated, service_role;
drop policy if exists perfis_sel on public.perfis;
create policy perfis_sel on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()) or public.compartilha_obra(id));

-- 3) Uma política por ação (mesma regra de antes, sem duplicar avaliação)
drop policy if exists cert_all on public.certidoes;
create policy cert_ins on public.certidoes for insert to authenticated with check (tem_perfil_algum('{gestor,auxiliar}'::text[]));
create policy cert_upd on public.certidoes for update to authenticated using (tem_perfil_algum('{gestor,auxiliar}'::text[])) with check (tem_perfil_algum('{gestor,auxiliar}'::text[]));
create policy cert_del on public.certidoes for delete to authenticated using (tem_perfil_algum('{gestor,auxiliar}'::text[]));
drop policy if exists cert_sel on public.certidoes;
create policy cert_sel on public.certidoes for select to authenticated using (tem_perfil_algum('{gestor,auxiliar,almoxarife,apontador}'::text[]));

drop policy if exists med_sel on public.medicoes;
drop policy if exists med_sel_direto on public.medicoes;
create policy med_sel on public.medicoes for select to authenticated using (
  medicao_visivel(id) or (tem_perfil(obra_id, '{admin,gestor,auxiliar,fiscal}'::text[]) and (perfil_obra(obra_id) <> 'fiscal' or status <> 'rascunho')));

drop policy if exists uo_all on public.usuarios_obras;
drop policy if exists uo_sel on public.usuarios_obras;
create policy uo_sel on public.usuarios_obras for select to authenticated using (
  user_id = (select auth.uid()) or tem_perfil(obra_id, '{admin,gestor}'::text[]) or (select public.is_admin()));
create policy uo_ins on public.usuarios_obras for insert to authenticated with check ((select public.is_admin()));
create policy uo_upd on public.usuarios_obras for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy uo_del on public.usuarios_obras for delete to authenticated using ((select public.is_admin()));

-- 4) Índices duplicados
drop index if exists public.rdo_equipamentos_rdo_idx;
drop index if exists public.rdo_servicos_rdo_idx;
