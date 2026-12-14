import {categoria,conexaoPrevia} from '../../backend/diagnostico-previa.js';
import {createPortal} from '../../backend/server.js';
const gets=new Set(['totem','mapa/perfil']);
const posts=new Set(['mapa/entrar','sair','mapa/excel-consultar','mapa/excel-publicar','mapa/relatorio','mapa/balcao','mapa/pegar','mapa/entregar']);
let handle, pool;
async function query(sql,values){
  let etapa='url', client;
  try {
    const connectionString=conexaoPrevia(process.env.MAPA_NEON_URL);
    etapa='driver';
    if(!pool){
      const driver=await import('pg');
      const Pool=driver.Pool ?? driver.default.Pool;
      if(!pool){
        pool=new Pool({connectionString,max:2,connectionTimeoutMillis:12000,
          query_timeout:12000,idleTimeoutMillis:5000,allowExitOnIdle:true});
        pool.on('error',()=>console.warn('Prévia: conexão ociosa encerrada'));
      }
    }
    etapa='conexao';
    client=await pool.connect();
    etapa='consulta';
    return await client.query(sql,values);
  } catch(err) {
    const codigo=etapa==='url' && err.message==='PAPEL'?'PAPEL':categoria(err,etapa);
    throw Object.assign(Error('Prévia: '+codigo),{status:503});
  } finally { client?.release(); }
}
export default async function handler(req,res){
  const env=process.env;
  const origins=[env.VERCEL_URL,env.VERCEL_BRANCH_URL].filter(Boolean).map(host=>'https://'+host);
  const origin=origins[0];
  const op=new URL(req.url,'https://localhost').searchParams.get('op');
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  function error(status,erro){res.statusCode=status;res.end(JSON.stringify({erro}));}
  if(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='teste/mapa-vercel'||!env.VERCEL_URL||!env.MAPA_NEON_URL)return error(503,'Prévia sem configuração.');
  if(!(req.method==='GET'?gets:req.method==='POST'?posts:new Set()).has(op))return error(404,'Operação indisponível.');
  if(req.method==='POST'&&!origins.includes(req.headers.origin))return error(403,'Use a URL original da prévia.');
  // O servidor interno valida a origem canônica depois de validarmos os dois domínios da prévia.
  if(req.method==='POST')req.headers.origin=origin;
  if(!handle){
    const server=createPortal({
      FRONTEND_ORIGIN:origin,MAPA_NEON_ATIVO:'sim',MAPA_NEON_URL:env.MAPA_NEON_URL,
      queryMapa:query,cacheMapaMs:10000,
      SUPABASE_URL:'https://unused.invalid',SUPABASE_SECRET_KEY:'unused',
      SUPABASE_PUBLISHABLE_KEY:'unused',ADMIN_USER_ID:'unused'
    },async()=>{throw Error('Fora do piloto');});
    handle=server.listeners('request')[0].bind(server);
  }
  req.url='/api/'+op;
  return handle(req,res);
}
