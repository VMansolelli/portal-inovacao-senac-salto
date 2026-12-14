// Não interceptar o painel, APIs, cookies, operações de escrita ou outros sites.
const prefixo = 'salto-totem-tela-';
const versao = prefixo + '1';
const arquivos = new Set(['/totem.html','/totem-grade.css','/totem-base.js',
  '/totem-local.js','/totem-qr.js','/totem.js','/senac-logo.png']);
self.addEventListener('install', evento => evento.waitUntil(
  caches.open(versao).then(cache => cache.addAll([...arquivos]))
));
self.addEventListener('activate', evento => evento.waitUntil(
  caches.keys().then(nomes => Promise.all(nomes.filter(k =>
    k.startsWith(prefixo) && k !== versao).map(k => caches.delete(k))))
));
self.addEventListener('fetch', evento => {
  const req = evento.request;
  const url = new URL(req.url);
  if(req.method !== 'GET' || url.origin !== self.location.origin ||
     !arquivos.has(url.pathname) || url.search || req.headers.has('range')) return;
  evento.respondWith((async () => {
    const cache = await caches.open(versao);
    try {
      const resposta = await fetch(req, {signal: AbortSignal.timeout(8000)});
      if(resposta.ok && !resposta.redirected) {
        await cache.put(url.pathname,resposta.clone()).catch(()=>{});
        return resposta;
      }
      return resposta.status >= 500 ? (await cache.match(url.pathname)) || resposta : resposta;
    } catch(erro) {
      const copia = await cache.match(url.pathname);
      if(copia)return copia;
      throw erro;
    }
  })());
});
