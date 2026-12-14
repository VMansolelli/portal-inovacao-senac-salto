import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import handler from '../frontend/api/piloto.mjs';
import {createPortal} from './server.js';
import {today} from './mapa.js';
const origin='https://preview.example';
async function run(t,server){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return (path,data,cookie='')=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:data?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
}
test('prévia isolada, rotas e origem',async t=>{
  const call=await run(t,http.createServer(handler));
  Object.assign(process.env,{VERCEL_GIT_COMMIT_REF:'main',VERCEL_ENV:'production',VERCEL_URL:'preview.example',MAPA_NEON_URL:'mock'});
  assert.equal((await call('piloto?op=totem')).status,503);
  process.env.VERCEL_ENV='preview';
  assert.equal((await call('piloto?op=totem')).status,503);
  process.env.VERCEL_GIT_COMMIT_REF='recuperacao/mapa-producao';
  assert.equal((await call('piloto?op=admin')).status,404);
  assert.equal((await call('piloto?op=mapa/perfil')).status,403);
  process.env.VERCEL_URL='outro.example';
  assert.equal((await call('piloto?op=mapa/entrar',{})).status,403);
});
test('login, consulta, publicação de amanhã, tela do dia e saída com banco simulado',async t=>{
 const amanha=new Date(Date.parse(today()+'T12:00Z')+86400000).toISOString().slice(0,10);
 let publicado;
 const call=await run(t,createPortal({FRONTEND_ORIGIN:origin,SUPABASE_URL:'https://unused.invalid',SUPABASE_SECRET_KEY:'unused',SUPABASE_PUBLISHABLE_KEY:'unused',ADMIN_USER_ID:'unused',queryMapa:async(sql,args)=>{
 if(sql.includes('mapa.sessao'))return {rowCount:1};
 if(args[0]==='excel-publicar')publicado=JSON.parse(args[1]);
 return {rows:[{resultado:args[0]==='balcao'?{dia:today(),aulas:[]}:{revisao:null}}]};
 }}));
 const login=await call('mapa/entrar',{email:'teste@example.invalid',senha:'teste'});
 assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.match(cookie,/^__Host-mapa=/);
 assert.equal((await call('mapa/excel-consultar',{data:amanha},cookie)).status,200);
 assert.equal((await call('mapa/excel-publicar',{data:amanha,revisao:null,aulas:[{turma:'Teste',sala:'Sala 1',turno:0}]},cookie)).status,200);
 assert.equal(publicado.data,amanha);
 assert.equal((await (await call('totem')).json()).dia,today());
 assert.equal((await call('sair',{},cookie)).status,200);
});

test('consulta periódica é espaçada e pausa com a tela oculta',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const source=await readFile(new URL('../frontend/totem.js',import.meta.url),'utf8');
 const script=source.slice(source.indexOf('let ultimaConsulta'),source.indexOf("document.addEventListener('visibilitychange'"));
 let chamadas=0,espera=0;
 const context={document:{hidden:false},dados:{dia:'hoje'},diaAtual:()=>'hoje',
   atualizar:async()=>{chamadas++},clearTimeout(){},setTimeout(fn,ms){espera=ms}};
 runInNewContext(script,context);
 await context.consultarTotem();
 assert.equal(espera,900000);
 context.document.hidden=true;
 await context.consultarTotem();
 assert.equal(chamadas,1);
 context.document.hidden=false;
 context.dados=null;
 await context.consultarTotem();
 assert.equal(espera,120000);
});

import {categoria,conexaoMapa} from './diagnostico-previa.js';
test('categorias de falha independem dos detalhes privados',()=>{
  for(const [code,tipo] of Object.entries({'42501':'PERMISSAO','28P01':'AUTENTICACAO','42883':'ESTRUTURA','ENOTFOUND':'DNS','ETIMEDOUT':'TEMPO'})){
    assert.equal(categoria({code,message:'evento privado'},'consulta'),tipo);
  }
  assert.equal(categoria(new Error('evento privado'),'consulta'),'CONSULTA');
  assert.equal(categoria(new Error('evento privado'),'driver'),'DRIVER');
});
test('prévia aceita a URI do papel de teste e rejeita credenciais mascaradas ou administrativas',async t=>{
  const url='postgresql://mapa_vercel:exemplo@ep-teste-pooler.exemplo.neon.tech/neondb?sslmode=require&channel_binding=require';
  const direta=url.replace('-pooler.', '.');
  assert.equal(conexaoMapa(' '+url+'\n'),direta);
  assert.equal(conexaoMapa(direta),direta);
  const call=await run(t,http.createServer(handler));
  Object.assign(process.env,{VERCEL_GIT_COMMIT_REF:'recuperacao/mapa-producao',VERCEL_ENV:'preview',VERCEL_URL:'preview.example'});
  for(const [uri,tipo] of [[url.replace(':exemplo@',':*****@'),'URL_INVALIDA'],[url.replace('mapa_vercel','neondb_owner'),'PAPEL'],['texto privado','URL_INVALIDA']]){
    process.env.MAPA_NEON_URL=uri;
    const res=await call('piloto?op=totem');
    assert.equal(res.status,503);
    assert.deepEqual(await res.json(),{erro:'Prévia: '+tipo});
  }
});

test('driver Neon real, transporte HTTP simulado: tela, sessão, publicação sem repetição',async t=>{
  const call=await run(t,http.createServer(handler));
  Object.assign(process.env,{VERCEL_GIT_COMMIT_REF:'recuperacao/mapa-producao',VERCEL_ENV:'preview',VERCEL_URL:'preview.example',
    MAPA_NEON_URL:'postgresql://mapa_vercel:exemplo@ep-teste-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'});
  const {neonConfig}=await import('../frontend/node_modules/@neondatabase/serverless/index.mjs');
  const original=neonConfig.fetchFunction;
  t.after(()=>{neonConfig.fetchFunction=original;});
  const chamadas=[];
  neonConfig.fetchFunction=async(url,options)=>{
    const {query,params}=JSON.parse(options.body);
    chamadas.push({url,query,params,host:new URL(options.headers['Neon-Connection-String']).hostname});
    if(params[0]==='excel-publicar')return Response.json({message:'mensagem privada',code:'42501'},{status:400});
    const tela=params[0]==='balcao';
    const data={dia:today(),aulas:[{turma:'A',sala:'Sala 2',ocupada:true,indice:1}],abertas:[]};
    return Response.json({command:'SELECT',rowCount:1,fields:tela?[{name:'resultado',dataTypeID:3802}]:[],
      rows:tela?[[JSON.stringify(data)]]:[]});
  };
  const tela=await call('piloto?op=totem');
  const body=await tela.json();
  assert.equal(tela.status,200,JSON.stringify(body));
  assert.equal(body.aulas[0].chave_retirada,true);
  assert.equal(body.aulas[0].indice,undefined);
  assert.equal(new URL(chamadas[0].url).protocol,'https:');
  assert.equal(chamadas[0].host,'ep-teste.c-8.us-east-2.aws.neon.tech');
  assert.deepEqual(chamadas[0].params,['balcao','{}']);
  const login=await call('piloto?op=mapa/entrar',{email:'teste@example.invalid',senha:'exemplo'});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const publicar=await call('piloto?op=mapa/excel-publicar',{data:today(),revisao:null,aulas:[{turma:'A',sala:'Sala 2',turno:1}]},cookie);
  assert.equal(publicar.status,503);
  assert.deepEqual(await publicar.json(),{erro:'Prévia: PERMISSAO'});
  assert.equal(chamadas.filter(c=>c.params[0]==='excel-publicar').length,1);
});

test('08P01: somente leitura de controle, sem expor a mensagem privada',async t=>{
  const call=await run(t,http.createServer(handler));
  Object.assign(process.env,{VERCEL_GIT_COMMIT_REF:'recuperacao/mapa-producao',VERCEL_ENV:'preview',VERCEL_URL:'preview.example',
    MAPA_NEON_URL:'postgresql://mapa_vercel:exemplo@ep-teste-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require'});
  const {neonConfig}=await import('../frontend/node_modules/@neondatabase/serverless/index.mjs');
  const original=neonConfig.fetchFunction;
  t.after(()=>{neonConfig.fetchFunction=original;});
  for(const ok of [false,true]){
    const pedidos=[];
    neonConfig.fetchFunction=async(url,options)=>{
      const {query}=JSON.parse(options.body);
      pedidos.push(query);
      if(query==='SELECT 1' && ok)return Response.json({command:'SELECT',fields:[],rows:[],rowCount:1});
      return Response.json({message:'detalhes privados',code:'08P01'},{status:400});
    };
    const r=await call('piloto?op=mapa/balcao',{});
    assert.deepEqual(await r.json(),{erro:'Prévia: '+(ok?'LEITURA':'SESSAO')+'_PROTOCOLO'});
    assert.deepEqual(pedidos,['select mapa.chaves_excel_api($1,$2::jsonb) as resultado','SELECT 1']);
  }
});

test('produção requer domínio, branch, segredo e papel próprios e não revela erros internos',async t=>{
  const host='portal-inovacao-senac-salto-fronten.vercel.app';
  const env=process.env;
  const {neonConfig}=await import('../frontend/node_modules/@neondatabase/serverless/index.mjs');
  const original=neonConfig.fetchFunction;
  t.after(()=>{neonConfig.fetchFunction=original;});
  let consultas=0;
  neonConfig.fetchFunction=async(_,options)=>{
    consultas++;
    const url=new URL(options.headers['Neon-Connection-String']);
    assert.equal(url.username,'mapa_vercel_prod');
    assert.equal(url.hostname,'ep-ficticio.example.neon.tech');
    if(consultas===1)return Response.json({message:'privado',code:'42501'},{status:400});
    return Response.json({command:'SELECT',rowCount:1,fields:[{name:'resultado',dataTypeID:3802}],
      rows:[[JSON.stringify({dia:today(),aulas:[]})]]});
  };
  let dominio=host;
  const call=await run(t,http.createServer((req,res)=>{req.headers.host=dominio;return handler(req,res);}));
  const tela=()=>call('piloto?op=totem');
  Object.assign(env,{VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',
    MAPA_NEON_URL:'postgresql://mapa_vercel:exemplo@ep-ficticio.example.neon.tech/neondb?sslmode=require'});
  delete env.MAPA_NEON_PRODUCAO_URL;
  assert.equal((await tela()).status,503);
  env.MAPA_NEON_PRODUCAO_URL=env.MAPA_NEON_URL;
  assert.equal((await tela()).status,503);
  env.MAPA_NEON_PRODUCAO_URL=env.MAPA_NEON_URL.replace('mapa_vercel','mapa_vercel_prod');
  dominio='preview.example';
  assert.equal((await tela()).status,503);
  dominio=host;
  env.VERCEL_GIT_COMMIT_REF='recuperacao/mapa-producao';
  assert.equal((await tela()).status,503);
  env.VERCEL_ENV='preview';
  delete env.MAPA_NEON_URL;
  assert.equal((await tela()).status,503);
  env.MAPA_NEON_URL=env.MAPA_NEON_PRODUCAO_URL;
  assert.equal((await tela()).status,503);
  Object.assign(env,{VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main'});
  assert.equal((await call('piloto?op=mapa/entrar',{})).status,403);
  assert.equal(consultas,0);
  assert.deepEqual(await (await tela()).json(),{erro:'Serviço temporariamente indisponível.'});
  assert.equal((await tela()).status,200);
  assert.equal(consultas,2);
});
