import {randomBytes,createHash} from 'node:crypto';
import {today} from './mapa.js';
import {insist} from './validation.js';

const digest = token => createHash('sha256').update(token).digest('hex');

export function criarMapaNeon(config, queryTeste) {
  let pool, cache;
  async function query(sql, values = []) {
    if(queryTeste)return queryTeste(sql,values);
    pool ??= import('pg').then(({default: pg}) => new pg.Pool({
      connectionString: config.MAPA_NEON_URL, max: 3,
      connectionTimeoutMillis: 12000, query_timeout: 15000
    }));
    return (await pool).query(sql, values);
  }
  async function operacao(action, payload) {
    const publicar = action.startsWith('excel-');
    const fn = publicar ? 'mapa.mapa_excel_api' : 'mapa.chaves_excel_api';
    const {rows} = await query('select '+fn+'($1,$2::jsonb) as resultado',[action,JSON.stringify(payload)]);
    const resultado = rows[0].resultado;
    insist(!resultado?.conflict,resultado?.conflict,409);
    return resultado;
  }
  return {
    async login(email, senha) {
      insist(typeof email==='string' && typeof senha==='string' && senha.length<=1024,'Confira o e-mail e a senha.',403);
      const token=randomBytes(32).toString('hex');
      await query('delete from mapa.sessao where expira <= now()');
      const result=await query(`insert into mapa.sessao(digest,email,expira)
        select $3,email,now()+interval '8 hours' from mapa.apoio
        where email=lower(trim($1)) and senha_hash=crypt($2,senha_hash)`,[email,senha,digest(token)]);
      insist(result.rowCount===1,'Confira o e-mail e a senha do Apoio.',403);
      return token;
    },
    async validar(token) {
      insist(token && (await query('select 1 from mapa.sessao where digest=$1 and expira>now()',[digest(token)])).rowCount,'Entre com uma conta do Apoio.',403);
    },
    async sair(token) {await query('delete from mapa.sessao where digest=$1',[digest(token)]);},
    async executar(action,payload) {
      try {return await operacao(action,payload);}
      finally {if(['excel-publicar','pegar','entregar'].includes(action))cache=null;}
    },
    async tela() {
      const dia=today();
      if(!cache || cache.dia!==dia || cache.expira<Date.now()){
        const promessa=operacao('balcao',{}).then(({dia,aulas})=>({
          dia,aulas:aulas.map(({ocupada,indice,...aula})=>({...aula,chave_retirada:ocupada})),
          horarios:{ambientes:[]},itens:[],fotos:[],
          avisos:[
            {id:'video-fixo',tipo:'Vídeo',video:config.MAPA_VIDEO_ESQUERDA || config.MAPA_VIDEO_URL},
            {id:'reel-fixo',tipo:'Reel',video:config.MAPA_VIDEO_CENTRO || config.MAPA_VIDEO_URL}
          ].filter(item=>item.video).map(item=>({...item,titulo:'Senac Salto',videoFixo:true}))
        }));
        const atual={dia,expira:Date.now()+(config.cacheMapaMs??3600000),promessa};
        cache=atual;
        promessa.catch(()=>{if(cache===atual)cache=null;});
      }
      return cache.promessa;
    }
  };
}
