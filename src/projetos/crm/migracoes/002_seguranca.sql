-- O servidor indica quem está a trabalhar com set_config(..., true), dentro da transação.
-- O perfil nunca vem de fora: é lido da tabela de utilizadores, que confirma também
-- se a pessoa pertence mesmo à empresa indicada.
create function crm.empresa_atual() returns integer
language sql stable security definer set search_path = '' as $$
  select u.empresa_id from crm.utilizadores u
  where u.empresa_id = nullif(current_setting('app.empresa_id', true), '')::integer
    and u.id = nullif(current_setting('app.utilizador_id', true), '')::integer
    and u.ativo
$$;

create function crm.utilizador_atual() returns integer
language sql stable security definer set search_path = '' as $$
  select u.id from crm.utilizadores u
  where u.empresa_id = nullif(current_setting('app.empresa_id', true), '')::integer
    and u.id = nullif(current_setting('app.utilizador_id', true), '')::integer
    and u.ativo
$$;

create function crm.perfil_atual() returns text
language sql stable security definer set search_path = '' as $$
  select u.perfil from crm.utilizadores u
  where u.empresa_id = nullif(current_setting('app.empresa_id', true), '')::integer
    and u.id = nullif(current_setting('app.utilizador_id', true), '')::integer
    and u.ativo
$$;

-- Pessoas cujo trabalho o utilizador atual pode ver:
-- comercial, só ele próprio; chefe, a sua equipa; direção, toda a empresa.
create function crm.equipa_atual() returns setof integer
language sql stable security definer set search_path = '' as $$
  select u.id from crm.utilizadores eu
  join crm.utilizadores u on u.empresa_id = eu.empresa_id
  where eu.empresa_id = nullif(current_setting('app.empresa_id', true), '')::integer
    and eu.id = nullif(current_setting('app.utilizador_id', true), '')::integer
    and eu.ativo
    and (eu.perfil = 'direcao' or u.id = eu.id or (eu.perfil = 'chefe' and u.chefe_id = eu.id))
$$;

grant select on crm.utilizadores to crm_identidade;
alter function crm.empresa_atual() owner to crm_identidade;
alter function crm.utilizador_atual() owner to crm_identidade;
alter function crm.perfil_atual() owner to crm_identidade;
alter function crm.equipa_atual() owner to crm_identidade;
revoke execute on all functions in schema crm from public;
grant execute on function crm.empresa_atual(), crm.utilizador_atual(), crm.perfil_atual(), crm.equipa_atual() to crm_app, crm_dono;
grant execute on function crm.simples(text), crm.preparar_oportunidade() to crm_app;

-- FORCE aplica as políticas também ao dono das tabelas.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'crm' loop
    execute format('alter table crm.%I owner to crm_dono', t);
    execute format('alter table crm.%I enable row level security', t);
    execute format('alter table crm.%I force row level security', t);
  end loop;
end $$;

grant select on all tables in schema crm to crm_app;
grant insert, update on crm.clientes, crm.oportunidades to crm_app;
grant insert, update, delete on crm.contactos to crm_app;
grant update on crm.condicoes to crm_app;
grant insert on crm.atividades to crm_app;

create policy identidade on crm.utilizadores for select to crm_identidade using (true);

create policy ver on crm.empresas for select to crm_app
  using (id = (select crm.empresa_atual()));
create policy ver on crm.utilizadores for select to crm_app
  using (empresa_id = (select crm.empresa_atual()));

create policy ver on crm.clientes for select to crm_app
  using (empresa_id = (select crm.empresa_atual()));
create policy criar on crm.clientes for insert to crm_app
  with check (empresa_id = (select crm.empresa_atual()) and responsavel_id in (select crm.equipa_atual()));
create policy alterar on crm.clientes for update to crm_app
  using (empresa_id = (select crm.empresa_atual()) and responsavel_id in (select crm.equipa_atual()))
  with check (empresa_id = (select crm.empresa_atual()) and responsavel_id in (select crm.equipa_atual()));

create policy ver on crm.condicoes for select to crm_app
  using (empresa_id = (select crm.empresa_atual()));
create policy alterar on crm.condicoes for update to crm_app
  using (empresa_id = (select crm.empresa_atual()) and (select crm.perfil_atual()) = 'direcao')
  with check (empresa_id = (select crm.empresa_atual()) and (select crm.perfil_atual()) = 'direcao');

create policy tudo on crm.contactos for all to crm_app
  using (empresa_id = (select crm.empresa_atual()))
  with check (empresa_id = (select crm.empresa_atual()));

create policy tudo on crm.oportunidades for all to crm_app
  using (empresa_id = (select crm.empresa_atual()) and responsavel_id in (select crm.equipa_atual()))
  with check (empresa_id = (select crm.empresa_atual()) and responsavel_id in (select crm.equipa_atual()));

-- Uma nota sobre uma oportunidade só é visível para quem vê a oportunidade:
-- a consulta interior passa também pelas políticas de crm.oportunidades.
create policy ver on crm.atividades for select to crm_app
  using (empresa_id = (select crm.empresa_atual()) and (oportunidade_id is null or exists (
    select 1 from crm.oportunidades o where o.empresa_id = atividades.empresa_id and o.id = atividades.oportunidade_id)));
create policy criar on crm.atividades for insert to crm_app
  with check (empresa_id = (select crm.empresa_atual()) and autor_id = (select crm.utilizador_atual())
    and (oportunidade_id is null or exists (
    select 1 from crm.oportunidades o where o.empresa_id = atividades.empresa_id and o.id = atividades.oportunidade_id
      and o.cliente_id = atividades.cliente_id)));
