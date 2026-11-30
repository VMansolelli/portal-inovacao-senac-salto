'use strict';
const form=el('form'),arquivo=form.elements.imagem,feedback=el('#retorno');
const tela=el('#recorte'),ctx=tela.getContext('2d'),zoom=el('#zoom');
const enviar=form.querySelector('[type=submit]');
const parametro=Number(new URLSearchParams(location.search).get('proporcao'));
const proporcao=parametro>=.1&&parametro<=10?parametro:16/9;
tela.width=Math.round(1080*Math.min(1,proporcao));
tela.height=Math.round(1080*Math.min(1,1/proporcao));
let imagem=null,x=0,y=0,ponteiro=null,versao=0;
enviar.disabled=true;
function desenhar(){
 if(!imagem)return;
 const w=imagem.naturalWidth*Number(zoom.value),h=imagem.naturalHeight*Number(zoom.value);
 x=Math.max(Math.min(0,tela.width-w),Math.min(Math.max(0,tela.width-w),x));
 y=Math.max(Math.min(0,tela.height-h),Math.min(Math.max(0,tela.height-h),y));
 ctx.fillStyle='#00365e';ctx.fillRect(0,0,tela.width,tela.height);
 ctx.drawImage(imagem,x,y,w,h);
}
arquivo.onchange=async()=>{
 const atual=++versao;
 imagem=null;ponteiro=null;enviar.disabled=true;el('#ajuste').hidden=true;arquivo.setCustomValidity('');feedback.textContent='';
 const file=arquivo.files[0];if(!file)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024){
   arquivo.setCustomValidity('Escolha uma foto JPG, PNG ou WebP de até 20 MB.');arquivo.reportValidity();return;
 }
 const url=URL.createObjectURL(file),foto=new Image();
 try{
   foto.src=url;await foto.decode();if(atual!==versao)return;
   imagem=foto;
   const sx=tela.width/foto.naturalWidth,sy=tela.height/foto.naturalHeight;
   zoom.min=Math.min(sx,sy);zoom.max=Math.max(sx,sy)*3;zoom.value=Math.max(sx,sy);
   x=(tela.width-foto.naturalWidth*zoom.value)/2;y=(tela.height-foto.naturalHeight*zoom.value)/2;
   el('#ajuste').hidden=false;desenhar();enviar.disabled=false;
 }catch{if(atual===versao)feedback.textContent='Não foi possível abrir a foto. Escolha outra imagem.';}
 finally{URL.revokeObjectURL(url);}
};
zoom.oninput=()=>{
 if(!imagem)return;
 const anterior=zoom.dataset.anterior||Math.max(tela.width/imagem.naturalWidth,tela.height/imagem.naturalHeight);
 const fator=zoom.value/anterior;
 x=tela.width/2+(x-tela.width/2)*fator;y=tela.height/2+(y-tela.height/2)*fator;
 zoom.dataset.anterior=zoom.value;desenhar();
};
arquivo.addEventListener('change',()=>delete zoom.dataset.anterior);
tela.onpointerdown=e=>{if(ponteiro||!imagem||enviar.disabled)return;tela.setPointerCapture(e.pointerId);ponteiro={id:e.pointerId,x:e.clientX,y:e.clientY};};
tela.onpointermove=e=>{
 if(ponteiro?.id!==e.pointerId)return;
 const r=tela.getBoundingClientRect();x+=(e.clientX-ponteiro.x)*tela.width/r.width;y+=(e.clientY-ponteiro.y)*tela.height/r.height;
 ponteiro.x=e.clientX;ponteiro.y=e.clientY;desenhar();
};
tela.onlostpointercapture=()=>{ponteiro=null;};
tela.onkeydown=e=>{
 const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];
 if(!delta||enviar.disabled)return;e.preventDefault();x+=delta[0];y+=delta[1];desenhar();
};
form.onsubmit=async e=>{
 e.preventDefault();if(enviar.disabled||!imagem)return;
 enviar.disabled=true;arquivo.disabled=true;zoom.disabled=true;feedback.textContent='Enviando foto…';
 try{
   let jpeg=tela.toDataURL('image/jpeg',.82);
   for(const qualidade of [.68,.5,.35]){if(jpeg.length<650000)break;jpeg=tela.toDataURL('image/jpeg',qualidade);}
   await pedido('galeria/enviar',{imagem:jpeg,aceite:form.elements.aceite.checked});
   form.reset();await arquivo.onchange();feedback.textContent='Foto enviada. Ela poderá aparecer no totem depois da aprovação.';
 }catch(err){feedback.textContent=err.message||'Falha no envio. Tente novamente.';}
 finally{arquivo.disabled=false;zoom.disabled=false;enviar.disabled=!imagem;}
};
