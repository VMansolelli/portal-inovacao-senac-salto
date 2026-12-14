import {createHash} from 'node:crypto';

// Uma consulta compartilhada por processo, exclusivamente para o conteúdo público.
export function criarConteudoTotem(ler, agora=Date.now) {
  let pendente, atual, tentarEm=0;
  async function atualizar(){
    try {
      const {avisos,itens,fotos,horarios} = await ler();
      if(!Array.isArray(avisos)||!Array.isArray(itens)||!horarios) throw Error();
      const corpo = JSON.stringify({avisos,itens,fotos:fotos??[],horarios});
      const etag = '"' + createHash('sha256').update(corpo).digest('hex') + '"';
      atual={corpo,etag,expira:agora()+15*60_000};
    } catch {
      tentarEm=agora()+5*60_000;
      throw Error('Conteúdo indisponível');
    }
  }
  return async function responder(req,res) {
    if(agora()<tentarEm)throw Error('Conteúdo indisponível');
    if(!atual || agora()>=atual.expira){
      pendente ??= atualizar().finally(()=>{pendente=null;});
      await pendente;
    }
    res.setHeader('ETag',atual.etag);
    res.setHeader('Cache-Control','private, no-cache');
    if(req.headers['if-none-match']===atual.etag){
      res.writeHead(304);
      return res.end();
    }
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
    res.end(atual.corpo);
  };
}
