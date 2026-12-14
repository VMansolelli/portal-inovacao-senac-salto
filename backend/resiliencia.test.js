import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPortal} from './server.js';
import {criarConteudoTotem} from './conteudo-totem.js';
import handler from '../frontend/api/piloto.mjs';

const fonte=nome=>readFileSync(new URL('../frontend/'+nome+'.js',import.meta.url),'utf8');
const pausa=()=>new Promise(resolve=>setImmediate(resolve));
const dia='2026-12-14';
const aula={turma:'Design',sala:'Sala 2',turno:0,docente:'Docente',chave_retirada:true,retirante:'Privado'};
const armazenamento=()=>{
  const valores=new Map();
  return {getItem:k=>valores.get(k),setItem:(k,v)=>valores.set(k,v),removeItem:k=>valores.delete(k),valores};
};
async function tela(info,localStorage=armazenamento(),extras={}){
  const elementos={}, consultas=[], timers=[];
  function el(k){return elementos[k]??={dataset:{},querySelectorAll:()=>[],querySelector:()=>null,
    removeAttribute(){},classList:{toggle(){}}};}
  const app={localStorage,navigator:{},el,document:{addEventListener(){},body:el('body')},
    window:{addEventListener(){}},desenharQR(){},setInterval(){},clearTimeout(){},
    setTimeout(fn,ms){timers.push({fn,ms});return timers.length;},
    pedido:async op=>{consultas.push(op);if(!info)throw Error();return info;},
    diaAtual:()=>dia,h:String,horaAtual:()=>'09:00',AbortSignal,URL,Response,...extras};
  runInNewContext(fonte('totem-local')+'\n'+fonte('totem'),app);
  await pausa();
  return {app,el,consultas,timers};
}

test('reinício sem rede conserva as aulas de hoje, sem indicar chaves ou guardar retirantes',async()=>{
  const local=armazenamento();
  const rede=await tela({dia,aulas:[aula]},local);
  assert.match(rede.el('#aulas').innerHTML,/Chave retirada/);
  assert.deepEqual(rede.consultas,['totem']);
  assert.doesNotMatch([...local.valores.values()].join(),/Privado|retirante|chave_retirada/);
  const offline=await tela(null,local);
  assert.match(offline.el('#status').textContent,/Cópia local/);
  assert.match(offline.el('#aulas').innerHTML,/Design/);
  assert.doesNotMatch(offline.el('#aulas').innerHTML,/Chave/);
  assert.equal(offline.timers.at(-1).ms,120000);
  for(const atraso of [240000,480000,900000,900000]){
    await offline.app.consultarTotem();
    assert.equal(offline.timers.at(-1).ms,atraso);
  }
  offline.app.diaAtual=()=>'2026-12-15';
  offline.app.restaurar();
  assert.doesNotMatch(offline.el('#aulas').innerHTML,/Design/);
  assert.equal(local.valores.size,0);
});
test('resposta inválida preserva a grade e recuperação aceita dia vazio',async()=>{
  const {app,el}=await tela({dia,aulas:[aula]});
  app.pedido=async()=>({dia,aulas:[null]});
  await app.consultarTotem();
  assert.match(el('#aulas').innerHTML,/Design/);
  app.pedido=async()=>({dia,aulas:[]});
  await app.consultarTotem();
  assert.match(el('#aulas').innerHTML,/Sem aulas/);
  assert.equal(el('#status').textContent,'');
});
test('disco bloqueado e falha de mídia não interrompem as salas',async()=>{
  let requisicoes=0;
  const local={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};
  const {el,app}=await tela({dia,aulas:[aula],conteudoAtivo:true},local,{
    fetch:async()=>{requisicoes++;throw Error();}
  });
  assert.equal(requisicoes,1);
  assert.match(el('#aulas').innerHTML,/Design/);
  app.pedido=async()=>{throw Error()};
  await app.consultarTotem();
  assert.match(el('#aulas').innerHTML,/Design/);
});
test('sem ativação explícita não consulta mídias, mesmo ao navegar pelos turnos',async()=>{
  let chamadas=0;
  const {app}=await tela({dia,aulas:[aula]},armazenamento(),{fetch:async()=>{chamadas++;throw Error()}});
  await app.consultarConteudo(true);
  app.grade();app.grade();
  assert.equal(chamadas,0);
});
test('mesma mídia em duas telas e após reinício usa apenas um download',async()=>{
  const arquivos=new Map();
  let downloads=0;
  const extras={window:{addEventListener(){},caches:{open:async()=>({
    keys:async()=>[],put:async(k,v)=>arquivos.set(k,v),match:async k=>arquivos.get(k)?.clone()
  })}},fetch:async()=>{downloads++;return new Response('arquivo')}};
  const video='https://example.invalid/storage/v1/object/public/totem-videos/a.mp4';
  for(let i=0;i<2;i++){
    const {app}=await tela({dia,aulas:[]},armazenamento(),extras);
    app.atualizarCacheDeVideos({avisos:[{video}]});
    const player={hasAttribute:()=>false,isConnected:true,dataset:{video}};
    const box={querySelector:()=>player};
    await Promise.all([app.iniciarVideo(box),app.iniciarVideo(box)]);
    assert.match(player.src,/^blob:/);
  }
  assert.equal(downloads,1);
});
test('falhas de vídeo não repetem download em sequência',async()=>{
  let tentativas=0;
  const {app}=await tela({dia,aulas:[]},armazenamento(),{fetch:async()=>{tentativas++;throw Error()}});
  const box={querySelector:()=>({hasAttribute:()=>true,isConnected:false,dataset:{video:'https://example.invalid/a.mp4'}})};
  for(let i=0;i<10;i++)await app.iniciarVideo(box);
  assert.equal(tentativas,1);
});
async function rodar(t,server){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return (path,opts)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,opts);
}
test('Render simulado compartilha leitura, omite aulas e usa 304 para conteúdo inalterado',async t=>{
  let chamadas=0;
  const config={FRONTEND_ORIGIN:'https://teste.invalid',SUPABASE_URL:'https://banco.invalid',ADMIN_USER_ID:'teste',
    SUPABASE_SECRET_KEY:'teste',SUPABASE_PUBLISHABLE_KEY:'teste',TOTEM_CONTEUDO_ATIVO:'sim'};
  const get=await rodar(t,createPortal(config,async()=>{
    chamadas++;
    return Response.json({avisos:[],itens:[],fotos:[],horarios:{},aulas:[aula]});
  }));
  const [a,b]=await Promise.all([get('totem/conteudo'),get('totem/conteudo')]);
  assert.equal(a.status,200);assert.equal(b.status,200);
  assert.equal((await a.json()).aulas,undefined);
  const resp=await get('totem/conteudo',{headers:{'If-None-Match':a.headers.get('etag')}});
  assert.equal(resp.status,304);assert.equal(await resp.text(),'');
  assert.equal(chamadas,1);
});
test('falha do Supabase impõe pausa de cinco minutos por processo',async()=>{
  let agora=0, chamadas=0;
  const responder=criarConteudoTotem(async()=>{chamadas++;throw Error()},()=>agora);
  await assert.rejects(responder());await assert.rejects(responder());
  assert.equal(chamadas,1);
  agora=300001;await assert.rejects(responder());assert.equal(chamadas,2);
});
test('prévia fictícia exibe 23 aulas sem segredo e recusa gravação',async t=>{
  Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'otimizacao/totem-resiliente'});
  const get=await rodar(t,http.createServer(handler));
  const demo=await (await get('piloto?op=totem')).json();
  assert.equal(demo.demonstracao,true);
  assert.equal(demo.aulas.length,23);
  assert.equal((await get('piloto?op=mapa/pegar',{method:'POST'})).status,503);
});
test('o modo offline só atende arquivos públicos do totem e deixa as APIs fora do cache',async()=>{
  const eventos={};
  const origem='https://teste.invalid';
  const contexto={URL,AbortSignal,self:{location:{origin:origem},addEventListener:(k,fn)=>eventos[k]=fn},
    caches:{open:async()=>({match:async()=>new Response('local')})},fetch:async()=>{throw Error()}};
  runInNewContext(fonte('totem-sw'),contexto);
  const buscar=(url,method='GET')=>{
    let resposta;
    eventos.fetch({request:new Request(new URL(url,origem),{method}),respondWith:r=>resposta=r});
    return resposta;
  };
  for(const path of ['/api/piloto?op=totem','/mapa.html','/api/totem/conteudo','/','https://outro.invalid/totem.html'])
    assert.equal(buscar(path),undefined);
  assert.equal(buscar('/totem.html','POST'),undefined);
  assert.equal(await (await buscar('/totem.html')).text(),'local');
});
test('vídeos e galeria ficam desligados na retomada inicial do conteúdo',async t=>{
  for(const ativo of [false,true]){
    const config={FRONTEND_ORIGIN:'https://teste.invalid',SUPABASE_URL:'https://banco.invalid',ADMIN_USER_ID:'teste',
      SUPABASE_SECRET_KEY:'teste',SUPABASE_PUBLISHABLE_KEY:'teste',TOTEM_CONTEUDO_ATIVO:'sim'};
    if(ativo)Object.assign(config,{TOTEM_VIDEOS_ATIVOS:'sim',TOTEM_GALERIA_ATIVA:'sim'});
    const get=await rodar(t,createPortal(config,async()=>Response.json({
      avisos:[{arquivo:'filme.mp4'}],itens:[{tipo:'noticia',titulo:'Teste',video:'a'}],fotos:['1'],horarios:{}})));
    const dados=await (await get('totem/conteudo')).json();
    assert.equal(dados.itens[0].titulo,'Teste');
    assert.equal(dados.fotos.length,Number(ativo));
    assert.equal(dados.avisos.length,Number(ativo));
    assert.equal(!!dados.itens[0].video,ativo);
    if(ativo)assert.equal(dados.avisos[0].video,'https://banco.invalid/storage/v1/object/public/totem-videos/filme.mp4');
  }
});
test('conteúdo secundário não substitui a grade, e o próximo pedido valida ETag',async()=>{
  const pedidos=[];
  const {app,el}=await tela({dia,aulas:[aula],conteudoAtivo:true},armazenamento(),{
    fetch:async(url,opts)=>{
      pedidos.push([url,opts.headers]);
      if(pedidos.length===2)return new Response(null,{status:304});
      return Response.json({avisos:[],itens:[{tipo:'noticia',titulo:'Aviso local'}],fotos:[],horarios:{},aulas:[]},{headers:{etag:'"teste"'}});
    }
  });
  await app.consultarConteudo();
  assert.equal(pedidos[1][1]['If-None-Match'],'"teste"');
  assert.match(el('#noticia-corpo').innerHTML,/Aviso local/);
  assert.match(el('#aulas').innerHTML,/Design/);
});
