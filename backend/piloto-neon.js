import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {createPortal} from './server.js';

const origin = process.env.RENDER_EXTERNAL_URL || process.env.FRONTEND_ORIGIN;
const portal = createPortal({
  FRONTEND_ORIGIN: origin,
  MAPA_VIDEO_ESQUERDA: new URL('/totem-esquerda-345270bc7272.mp4', origin).href,
  MAPA_VIDEO_CENTRO: new URL('/totem-centro-a332c7181728.mp4', origin).href,
  MAPA_NEON_ATIVO: 'sim',
  MAPA_NEON_URL: process.env.MAPA_NEON_URL,
  SUPABASE_URL: 'https://unused.invalid',
  SUPABASE_SECRET_KEY: 'unused',
  SUPABASE_PUBLISHABLE_KEY: 'unused',
  ADMIN_USER_ID: 'unused'
}, async () => {throw Error('Serviço fora do piloto');});

const files = new Set([
  'totem-esquerda-345270bc7272.mp4',
  'totem-centro-a332c7181728.mp4',
  'mapa.html','mapa-ui.js','mapa.css','mapa-excel.js','pdf.js',
  'balcao-permanente.png','balcao-permanente.pdf',
  'totem.html','totem-base.js','totem-grade.css','totem-qr.js','totem.js','senac-logo.png'
]);
const types = {'.mp4':'video/mp4','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.pdf':'application/pdf'};
const endpoints = new Set(['GET /health','GET /api/totem','GET /api/mapa/perfil',
  'POST /api/mapa/entrar','POST /api/sair','POST /api/mapa/excel-consultar',
  'POST /api/mapa/excel-publicar','POST /api/mapa/relatorio','POST /api/mapa/balcao',
  'POST /api/mapa/pegar','POST /api/mapa/entregar']);
http.createServer(async(req,res)=>{
  const path = (req.url || '/').split('?')[0];
  if(endpoints.has(req.method+' '+path))return portal.emit('request',req,res);
  const file = path==='/'?'mapa.html':path.slice(1);
  if(req.method==='GET' && files.has(file)){
    try{
      const bytes=await readFile(new URL('../frontend/'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':types[extname(file)],'X-Robots-Tag':'noindex','Cache-Control':file.endsWith('.mp4')?'public, max-age=31536000, immutable':'no-store'});
      return res.end(bytes);
    }catch{}
  }
  res.writeHead(404);res.end();
}).listen(Number(process.env.PORT||3000),'0.0.0.0');
