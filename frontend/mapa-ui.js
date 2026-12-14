'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nowDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const br=d=>d?.split('-').reverse().join('/')||'';
const time=t=>t?.slice(0,5)||'';
const stamp=t=>t?new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'';
const offset=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*86400000).toISOString().slice(0,10);
const btn=(label,action,id='',css='')=>`<button type="button" class="${css}" ${action==='prev'?'aria-label="Data anterior"':action==='next'?'aria-label="Próxima data"':''} data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const input=(label,name,type='text',value='',attrs='required')=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select=(label,name,items,selected='',required=true)=>`<label>${label}<select name="${name}" ${required?'required':''}><option value="">Selecione</option>${items.map(([v,l])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
const submit=t=>`<button class="accent" type="submit">${esc(t)}</button>`;
const detalheAula=aula=>[aula.turma, aula.horario?.trim().replace(/\bas\b/gi,'às'), aula.docente?.trim()||'—'].filter(Boolean).join(' · ');
const labelType={sala:'Salas',curso:'Cursos',turma:'Turmas',docente:'Docentes'};
const tabs={excel:'Mapa do Excel',relatorio:'Relatório de chaves',qr:'QR das chaves',acessos:'Permissões'};
let staff=null,activeTab='excel',date=nowDay(),generation=0,balcao;
let turnoBalcao;
const desk=()=>location.hash==='#chaves';
function say(msg){$('#status').textContent=msg;}
async function api(action,data){
 const r=await fetch('/api/piloto?op='+(action==='sair'?'sair':'mapa/'+action),data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
 let result;try{result=await r.json();}catch{throw Error('Serviço indisponível. Confira o deploy do backend.');}
 if(!r.ok)throw Object.assign(Error(result.erro||'Operação indisponível.'),{status:r.status});return result;
}

function formWire(form,fn,feedback){
 form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;feedback.textContent='';
  try{await fn(Object.fromEntries(new FormData(form)),form);}catch(err){feedback.textContent=err.message;}finally{b.disabled=false;}};
}
function modal(title,markup,fn,buttonText='Salvar'){
 const dlg=$('#modal');$('#title').textContent=title;$('#error').textContent='';
 $('#dialogContent').innerHTML=fn?`<form class="form">${markup}${submit(buttonText)}</form>`:markup;
 if(!dlg.open)dlg.showModal();
 if(fn)formWire($('#dialogContent form'),fn,$('#error'));
 return $('#dialogContent form');
}
function done(msg){$('#modal').close();say(msg);return render();}
function codeBox(title,code,note){modal(title,`<p>${esc(note)}</p><label>Código<input value="${esc(code)}" readonly></label>`);}
$('#close').onclick=()=>$('#modal').close();
$('#modal').onclose=()=>$('#dialogContent').replaceChildren();
$('#print').onclick=()=>window.print();
async function entry(){
 generation++;staff=null;
 const hora=Number(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 turnoBalcao=hora<13?0:hora<19?1:2;date=nowDay();document.body.classList.toggle('desk',desk());
 $('.heading h1').textContent=desk()?'Retirada e devolução de chaves':'Mapa de salas';
 $('#campus').textContent=desk()?'Senac Salto · Docentes':'Senac Salto · Apoio';
 say('');$('#page').textContent='Carregando…';$('#tabs').innerHTML='';$('#print').hidden=true;$('#sair').hidden=true;
 if(!desk())try{staff=await api('perfil');}catch(err){if(err.status!==403)say(err.message);}
 await render();
}
function gate(){
 $('#page').innerHTML='<div class="acesso-quadro"><div class="acesso-marca"><b>Senac Salto</b><h1>Mapa de<br> salas<span>.</span></h1>'+$('.brand-mark').outerHTML+'</div><div class="acesso-form"><h2>Acesso ao Mapa de salas</h2><p>Entre com sua conta do Apoio para gerenciar o mapa.</p><form class="form">'+input('E-mail institucional','email','email','','required autocomplete="username"')+'<label>Senha<span class="senha-mapa"><input name="senha" type="password" autocomplete="current-password" required><button type="button" id="ver-senha">Mostrar</button></span></label>'+submit('Entrar no painel →')+'</form>'+'<p role="alert" class="gate-error"></p></div></div>';
 $('#ver-senha').onclick=e=>{const campo=$('.senha-mapa input');campo.type=campo.type==='password'?'text':'password';e.currentTarget.textContent=campo.type==='password'?'Mostrar':'Ocultar';};
 formWire($('#page form'),async d=>{await api('entrar',d);staff=await api('perfil');say('');await render();},$('.gate-error'));
}
async function render(){
 const run=++generation,mode=desk();
 document.body.classList.toggle('acesso-mapa',!mode&&!staff);
 $('#sair').hidden=mode||!staff;
 if(!mode&&!staff){$('#print').hidden=true;$('#tabs').replaceChildren();gate();return;}
 $('#tabs').innerHTML=mode?'':Object.entries(tabs).filter(([k])=>k!=='acessos'||staff.permissoesDisponiveis!==false).map(([k,v])=>`<button data-action="tab" data-id="${k}" aria-current="${activeTab===k?'page':'false'}">${v}</button>`).join('');
 $('#print').hidden=true;
 try{
 if(mode){
   const data=await api('balcao',{});if(run!==generation)return;
   balcao=data;
   const abertas=data.abertas.map(m=>row(m.dia===data.dia?m.aula.sala:m.aula.sala+' · '+br(m.dia),detalheAula(m.aula),btn('Devolver','entregar',m.id))).join('');
   const botoesTurno=['Manhã','Tarde','Noite'].map((t,i)=>'<button type="button" data-action="turno" data-id="'+i+'" aria-pressed="'+(i===turnoBalcao)+'" class="'+(i===turnoBalcao?'primary':'')+'">'+t+'</button>').join('');
   const aulas=data.aulas.filter(a=>a.turno===turnoBalcao).map(a=>row(a.sala,detalheAula(a),a.ocupada?'Chave em uso':btn('Retirar','pegar',a.indice,'primary'))).join('');
   $('#page').innerHTML=tools('Chaves · '+br(data.dia),btn('Atualizar lista','retry'))+
     (abertas?'<h2>Devolver uma chave</h2>'+abertas:'')+'<h2>Retirar para uma aula</h2><nav class="buttons" aria-label="Turno da retirada">'+botoesTurno+'</nav>'+ (aulas||'<p>Nenhuma aula publicada neste turno.</p>');
 }else if(activeTab==='excel'){abrirImportacao($('#page'),api);
 }else if(activeTab==='relatorio'){
   const lista=await api('relatorio',{data:date});if(run!==generation)return;
   $('#page').innerHTML=tools('Relatório de chaves',dateField())+'<p>Retiradas e devoluções da data escolhida, incluindo todas as chaves ainda em uso.</p>'+
    (lista.map(m=>row(m.aula.sala+' · '+m.aula.turma,'Retirada: '+m.retirante+' · '+stamp(m.retirada)+(m.devolucao?' | Devolução: '+m.devolvente+' · '+stamp(m.devolucao):' | Aguardando devolução'), '')).join('')||'<p>Nenhum movimento.</p>')+btn('Baixar relatório em PDF','pdf-chaves','','primary');
 }else if(activeTab==='qr'){
   const oficial=location.origin==='https://portal-inovacao-senac-salto-fronten.vercel.app';
   $('#page').innerHTML=tools('QR das chaves','')+
     (oficial?'<p>Use este código no balcão para retirada e devolução.</p>':'<p>Somente para testes. Não distribua este código.</p>')+
     '<div id="codigo" style="width:min(260px,85%)"></div>';
   desenharQR($('#codigo'),location.origin+'/mapa.html#chaves');
   if(oficial){
     const link=document.createElement('a');
     link.download='chaves-senac-salto.svg';
     link.href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent($('#codigo svg').outerHTML);
     link.textContent='Baixar QR em SVG';
     $('#page').append(link);
   }
 }else{
  const list=await api('permissoes/lista');if(run!==generation)return;
  $('#page').innerHTML=tools('Permissões do Apoio','')+(list.map(x=>row(x.nome,x.email+' · '+x.estado,x.estado==='ativa'?(staff.master?btn('Excluir acesso','master/revogar',x.id,'danger'):''):btn('Aprovar / emitir convite','permissoes/aprovar',x.id)+(staff.master?btn('Rejeitar','master/rejeitar',x.id):''))).join('')||'<p>Nenhuma solicitação. </p>');
 }
 }catch(err){
   if(run!==generation)return;
   if(err.status===403&&!mode){
     try{await api('perfil');}
     catch(perfilErro){
       if(run!==generation)return;
       if(perfilErro.status===403){staff=null;say('Entre novamente para acessar o Mapa de salas.');return render();}
     }
   }
   if(run!==generation)return;
   $('#page').innerHTML=btn('Tentar novamente','retry');say(err.message);
 }
}
const tools=(title,buttons)=>`<div class="tools no-print"><h2>${esc(title)}</h2>${buttons}</div>`;
const row=(title,sub,actions)=>`<article class="row"><div><strong>${esc(title)}</strong><p class="muted">${esc(sub)}</p></div><div class="buttons">${actions}</div></article>`;
const dateField=()=>`<label>Data<input id="date" type="date" value="${date}" required></label>`;
async function act(action,id){
 if(action==='turno'){turnoBalcao=Number(id);return render();}
 if(action==='retry'){say('');return render();}
 if(action==='tab'){activeTab=id;say('');return render();}
 if(action==='pdf-chaves'){
   const dia=date;const lista=await api('relatorio',{data:dia});baixarRelatorioChaves(dia,lista,stamp);return;
 }
 if(action==='pegar'||action==='entregar'){
   const pegar=action==='pegar';
   const aula=pegar?balcao.aulas.find(a=>a.indice===Number(id)):balcao.abertas.find(m=>m.id===id)?.aula;
   if(!aula)return render();
   const origem=pegar?{revisao:balcao.revisao,indice:Number(id),pedido:crypto.randomUUID()}:{id};
   return modal(pegar?'Retirar chave':'Devolver chave','<h3>'+esc(aula.sala)+'</h3><p>'+esc(detalheAula(aula))+'</p>'+input('Seu Nome','nome','text','','required maxlength="254" autocomplete="off"'),async d=>{
     await api(action,{...origem,nome:d.nome.trim()});await done((pegar?'Retirada':'Devolução')+' registrada · '+aula.sala);
   },pegar?'Confirmar retirada':'Confirmar devolução');
 }
 if(action==='solicitar')return modal('Solicitar acesso ao Apoio',input('Nome','nome')+input('E-mail institucional','email','email'),async d=>{await api(action,d);await done('Solicitação registrada para avaliação do Apoio.');},'Solicitar acesso');
 if(action==='ativar')return modal('Ativar convite do Apoio',input('E-mail','email','email')+input('Convite','codigo')+
   input('Senha (use a atual se já tiver conta)','senha','password','','required minlength="8"'),async d=>{await api(action,d);await done('Acesso ativado. Entre com e-mail e senha.');},'Ativar');
 if(action==='permissoes/aprovar'||action.startsWith('master/')){
   if(!confirm('Confirmar a decisão sobre este acesso ao Mapa de Salas?'))return;
   const r=await api(action,{id});await render();
   if(r.codigo)codeBox('Convite do Apoio',r.codigo,'Válido por 24 horas. Entregue ao solicitante após conferir sua identidade.');
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 b.disabled=true;
 try{await act(b.dataset.action,b.dataset.id||'');}catch(err){say(err.message);}finally{b.disabled=false;}
});
document.addEventListener('change',async e=>{if(e.target.id==='date'&&e.target.value){date=e.target.value;await render();}});
$('#sair').onclick=async()=>{try{await api('sair',{});activeTab='excel';await entry();}catch(err){say(err.message);}};
window.addEventListener('hashchange',()=>{if($('#modal').open)$('#modal').close();entry();});
entry();
