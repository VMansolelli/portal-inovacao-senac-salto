import {categoria,conexaoMapa} from '../../backend/diagnostico-previa.js';
import {createPortal} from '../../backend/server.js';
const gets=new Set(['totem','mapa/perfil']);
const posts=new Set(['mapa/entrar','sair','mapa/excel-consultar','mapa/excel-publicar','mapa/relatorio','mapa/balcao','mapa/pegar','mapa/entregar']);
const dominio='portal-inovacao-senac-salto-fronten.vercel.app';
let instancia;
// Cada operação é uma instrução independente. Não repetir gravações após timeout.
async function query(sql,values,url,producao){
  let etapa='url', db;
  try {
    const connectionString=conexaoMapa(url,producao);
    etapa='driver';
    const {neon}=await import('@neondatabase/serverless');
    db=neon(connectionString,{fullResults:true});
    etapa='https';
    return await db.query(sql,values,{fetchOptions:{signal:AbortSignal.timeout(15000)}});
  } catch(err) {
    if(producao)throw Object.assign(Error('Serviço temporariamente indisponível.'),{status:503});
    let codigo=etapa==='url' && err.message==='PAPEL'?'PAPEL':categoria(err,etapa);
    // Uma leitura de controle distingue falha da sessão de falha na operação.
    // Não executar a operação original novamente, nem repetir qualquer escrita.
    if (db && err.code==='08P01' && values?.[0]==='balcao' &&
        sql==='select mapa.chaves_excel_api($1,$2::jsonb) as resultado') {
      try {
        await db.query('SELECT 1',[],{fetchOptions:{signal:AbortSignal.timeout(5000)}});
        codigo='LEITURA_'+codigo;
      } catch(controle) {
        codigo='SESSAO_'+categoria(controle,'https');
      }
    }
    throw Object.assign(Error('Prévia: '+codigo),{status:503});
  }
}
export default async function handler(req,res){
  const env=process.env;
  const producao=env.VERCEL_ENV==='production' && env.VERCEL_GIT_COMMIT_REF==='main' && req.headers.host===dominio;
  const previa=env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='recuperacao/mapa-producao' && env.VERCEL_URL;
  const url=producao?env.MAPA_NEON_PRODUCAO_URL:previa?env.MAPA_NEON_URL:null;
  const origins=producao?['https://'+dominio]:[env.VERCEL_URL,env.VERCEL_BRANCH_URL].filter(Boolean).map(host=>'https://'+host);
  const origin=origins[0];
  const op=new URL(req.url,'https://localhost').searchParams.get('op');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  function error(status,erro){res.statusCode=status;res.end(JSON.stringify({erro}));}
  // Esta branch permite exercitar a tela sem chaves, contas ou bancos reais.
  if(env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='otimizacao/totem-resiliente' &&
     req.method==='GET' && op==='totem'){
    const dia=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
    const aulas=[6,7,10].flatMap((n,turno)=>Array.from({length:n},(_,i)=>({
      turma:'Turma de teste '+(i+1),sala:'Sala '+(i+1),turno,docente:'Demonstração',
      horario:['08:00 às 12:00','13:30 às 17:30','19:00 às 22:30'][turno],chave_retirada:i===0
    })));
    return res.end(JSON.stringify({dia,aulas,demonstracao:true}));
  }
  if(!url)return error(503,'Mapa indisponível neste ambiente.');
  if(!(req.method==='GET'?gets:req.method==='POST'?posts:new Set()).has(op))return error(404,'Operação indisponível.');
  if(req.method==='POST'&&!origins.includes(req.headers.origin))return error(403,'Origem inválida.');
  // O servidor interno valida a origem canônica depois de validarmos os dois domínios da prévia.
  if(req.method==='POST')req.headers.origin=origin;
  if(instancia?.url!==url || instancia.origin!==origin || instancia.producao!==producao){
    const server=createPortal({
      FRONTEND_ORIGIN:origin,
      conteudoAtivo:env.TOTEM_CONTEUDO_ATIVO==='sim',
      queryMapa:(sql,values)=>query(sql,values,url,producao),cacheMapaMs:10000,
      SUPABASE_URL:'https://unused.invalid',SUPABASE_SECRET_KEY:'unused',
      SUPABASE_PUBLISHABLE_KEY:'unused',ADMIN_USER_ID:'unused'
    },async()=>{throw Error('Fora do piloto');});
    instancia={url,origin,producao,handle:server.listeners('request')[0].bind(server)};
  }
  req.url='/api/'+op;
  return instancia.handle(req,res);
}
