-- Registo de alterações. É escrito por gatilhos que correm como dono das tabelas;
-- a aplicação só o pode ler, não pode acrescentar, alterar nem apagar linhas.
create policy ver on crm.registo for select to crm_app
  using (empresa_id = (select crm.empresa_atual()) and (
    (select crm.perfil_atual()) = 'direcao'
    or autor_id in (select crm.equipa_atual())
    or (tabela = 'oportunidades' and exists (
      select 1 from crm.oportunidades o where o.empresa_id = registo.empresa_id and o.id = registo.linha_id))));
create policy escrever on crm.registo for insert to crm_dono with check (true);

create function crm.registar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  linha jsonb := to_jsonb(coalesce(new, old));
begin
  insert into crm.registo (empresa_id, tabela, linha_id, operacao, antes, depois, autor_id)
  values (
    (linha ->> 'empresa_id')::integer,
    tg_table_name,
    coalesce(linha ->> 'id', linha ->> 'cliente_id')::integer,
    tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end,
    crm.utilizador_atual()
  );
  return null;
end $$;

create trigger registar after insert or update or delete on crm.clientes      for each row execute function crm.registar();
create trigger registar after update on crm.condicoes     for each row execute function crm.registar();
create trigger registar after insert or update or delete on crm.contactos     for each row execute function crm.registar();
create trigger registar after insert or update or delete on crm.oportunidades for each row execute function crm.registar();

-- Cada cliente novo recebe as condições normais; só a direção as muda depois.
create policy criar on crm.condicoes for insert to crm_dono with check (true);
create function crm.condicoes_iniciais() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into crm.condicoes (empresa_id, cliente_id) values (new.empresa_id, new.id);
  return null;
end $$;
create trigger condicoes_iniciais after insert on crm.clientes for each row execute function crm.condicoes_iniciais();

alter function crm.registar() owner to crm_dono;
alter function crm.condicoes_iniciais() owner to crm_dono;
revoke execute on function crm.registar(), crm.condicoes_iniciais() from public;
