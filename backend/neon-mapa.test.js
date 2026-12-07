import test from 'node:test';
import assert from 'node:assert/strict';
import {criarMapaNeon} from './neon-mapa.js';

test('totem compartilha leitura, omite retirantes e consulta novamente após movimento',async()=>{
  let consultas=0, ocupada=false;
  const mapa=criarMapaNeon({},async(sql,[op])=>{
    if(op==='pegar')ocupada=true;
    if(op==='entregar')ocupada=false;
    if(op==='balcao')consultas++;
    const resultado=op==='balcao'?{dia:'2026-12-06',abertas:[{retirante:'Pessoa'}],
      aulas:[{sala:'Sala 1',indice:0,ocupada}]}:{ok:true};
    return {rows:[{resultado}]};
  });
  const [a,b]=await Promise.all([mapa.tela(),mapa.tela()]);
  assert.deepEqual(a,b);assert.equal(consultas,1);assert.equal(a.abertas,undefined);
  assert.deepEqual(a.aulas,[{sala:'Sala 1',chave_retirada:false}]);
  await mapa.executar('pegar',{});assert.equal((await mapa.tela()).aulas[0].chave_retirada,true);
  await mapa.executar('entregar',{});assert.equal((await mapa.tela()).aulas[0].chave_retirada,false);
  assert.equal(consultas,3);
});
test('conflito de retirada é informado ao balcão',async()=>{
  const mapa=criarMapaNeon({},async()=>({rows:[{resultado:{conflict:'Chave já retirada'}}]}));
  await assert.rejects(mapa.executar('pegar',{}),{status:409});
});

test('os dois espaços recebem o mesmo vídeo fixo do piloto',async()=>{
  const video='https://midia.example/teste.mp4';
  const banco=async()=>({rows:[{resultado:{dia:'2026-12-06',aulas:[]}}]});
  const tela=await criarMapaNeon({MAPA_VIDEO_URL:video},banco).tela();
  assert.deepEqual(tela.avisos.map(a=>[a.tipo,a.video]),[['Vídeo',video],['Reel',video]]);
  assert.deepEqual((await criarMapaNeon({},banco).tela()).avisos,[]);
});
