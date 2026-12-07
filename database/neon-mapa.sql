-- Executar no SQL Editor do projeto Neon destinado ao mapa.
begin;
create schema if not exists mapa;
revoke all on schema mapa from public;
create extension if not exists pgcrypto;
create table if not exists mapa.apoio (
 email text primary key, senha_hash text not null
);
create table if not exists mapa.sessao (
 digest text primary key, email text not null references mapa.apoio(email) on delete cascade,
 expira timestamptz not null
);
create table if not exists mapa.excel_dia(dia date primary key, aulas jsonb not null, revisao uuid not null default gen_random_uuid());
revoke all on mapa.excel_dia from public;
create or replace function mapa.mapa_excel_api(op text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare dia_alvo date:=(p->>'data')::date; versao uuid;
begin
 if op='excel-consultar' then
   select revisao into versao from mapa.excel_dia where dia=dia_alvo;
 elsif op='excel-publicar' then
   if p->>'revisao' is null then
     insert into mapa.excel_dia(dia,aulas) values(dia_alvo,p->'aulas') on conflict do nothing returning revisao into versao;
   else
     update mapa.excel_dia set aulas=p->'aulas',revisao=gen_random_uuid()
       where dia=dia_alvo and revisao=(p->>'revisao')::uuid returning revisao into versao;
   end if;
   if versao is null then return '{"conflict":"O mapa foi atualizado por outra pessoa. Clique em Conferir mapa novamente."}';end if;
 else raise exception 'Operação inválida';end if;
 return jsonb_build_object('revisao',versao);
end $$;
revoke all on function mapa.mapa_excel_api(text,jsonb) from public;

create table if not exists mapa.chaves_excel(
 id uuid primary key, dia date not null, aula jsonb not null, sala text not null,
 retirante text not null, retirada timestamptz not null default now(),
 devolvente text, devolucao timestamptz
);
create unique index if not exists chave_excel_em_uso on mapa.chaves_excel(sala) where devolucao is null;
create index if not exists chave_excel_dia on mapa.chaves_excel(dia);
revoke all on mapa.chaves_excel from public;
create or replace function mapa.chaves_excel_api(op text,p jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare hoje date:=(now() at time zone 'America/Sao_Paulo')::date;
 folha mapa.excel_dia; item jsonb; chave text; resultado jsonb; data_rel date;
begin
 if op='balcao' then
   select * into folha from mapa.excel_dia where dia=hoje;
   return jsonb_build_object('dia',hoje,'revisao',folha.revisao,
    'aulas',coalesce((select jsonb_agg(a||jsonb_build_object('indice',n-1,'ocupada',exists(
      select 1 from mapa.chaves_excel m where m.sala=lower(regexp_replace(trim(a->>'sala'),'\s+',' ','g')) and m.devolucao is null)) order by n)
      from jsonb_array_elements(folha.aulas) with ordinality as t(a,n)),'[]'),
    'abertas',coalesce((select jsonb_agg(jsonb_build_object('id',id,'aula',aula,'dia',dia) order by retirada)
      from mapa.chaves_excel where devolucao is null),'[]'));
 elsif op='pegar' then
   select * into folha from mapa.excel_dia where dia=hoje for share;
   if folha.revisao is null or folha.revisao::text is distinct from p->>'revisao' then
     return '{"conflict":"O mapa mudou. Atualize a lista e selecione a aula novamente."}';end if;
   item:=folha.aulas->((p->>'indice')::integer);
   if item is null then return '{"conflict":"Aula indisponível. Atualize a lista."}';end if;
   chave:=lower(regexp_replace(trim(item->>'sala'),'\s+',' ','g'));
   insert into mapa.chaves_excel(id,dia,aula,sala,retirante)
   values((p->>'pedido')::uuid,hoje,item,chave,p->>'nome') on conflict do nothing;
   if not found and not exists(select 1 from mapa.chaves_excel where id=(p->>'pedido')::uuid and sala=chave and dia=hoje and retirante=p->>'nome') then
    return '{"conflict":"Esta chave já foi retirada. Atualize a lista."}';end if;
 elsif op='entregar' then
   update mapa.chaves_excel set devolucao=now(),devolvente=p->>'nome' where id=(p->>'id')::uuid and devolucao is null;
   if not found then return '{"conflict":"Esta retirada não está mais aberta. Atualize a lista."}';end if;
 elsif op='relatorio' then
   data_rel:=(p->>'data')::date;
   select coalesce(jsonb_agg(to_jsonb(m) order by retirada desc),'[]') into resultado from mapa.chaves_excel m
   where dia=data_rel or (devolucao at time zone 'America/Sao_Paulo')::date=data_rel or devolucao is null;
   return resultado;
 else raise exception 'Operação inválida';end if;
 return '{"ok":true}';
end $$;
revoke all on function mapa.chaves_excel_api(text,jsonb) from public;
commit;
select 'Mapa e chaves preparados' as resultado;
