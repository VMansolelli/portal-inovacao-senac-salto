// Apenas categorias fixas chegam à prévia. Não registrar mensagens, consultas ou credenciais.
export function categoria(err, etapa) {
  if (etapa === 'url') return 'URL_INVALIDA';
  if (etapa === 'driver') return 'DRIVER';
  const origem = err?.sourceError ?? err;
  if(origem?.name==='TimeoutError')return 'TEMPO';
  const codigo = err?.code || origem?.code || origem?.cause?.code;
  switch (codigo) {
    case '28P01': case '28000': return 'AUTENTICACAO';
    case '42501': return 'PERMISSAO';
    case '3D000': return 'BANCO';
    case '42883': case '42P01': case '3F000': case '42703': return 'ESTRUTURA';
    case 'ENOTFOUND': case 'EAI_AGAIN': return 'DNS';
    case 'ECONNREFUSED': case 'ECONNRESET': case 'EHOSTUNREACH': return 'REDE';
    case 'ETIMEDOUT': case '57014': return 'TEMPO';
    case '53300': case '57P03': return 'CAPACIDADE';
  }
  if (/timeout|timed out/i.test(err?.message)) return 'TEMPO';
  if (/ssl|tls|certificate/i.test(err?.message)) return 'TLS';
  if (/sasl|password|authentication|not permitted to log in/i.test(err?.message)) return 'AUTENTICACAO';
  if (/endpoint.*(disabled|suspended|quota)/i.test(err?.message)) return 'CAPACIDADE';
  if (/endpoint.*(not found|does not exist)|project.*not found/i.test(err?.message)) return 'ENDPOINT';
  if (codigo==='08P01') {
    if (/bind message|parameter count|parameters.*requires/i.test(err.message)) return 'PROTOCOLO_PARAMETROS';
    if (/startup parameter|startup packet|unsupported option/i.test(err.message)) return 'PROTOCOLO_INICIAL';
    if (/login|role|user does not exist/i.test(err.message)) return 'PROTOCOLO_LOGIN';
    if (/endpoint|project id|sni/i.test(err.message)) return 'PROTOCOLO_ENDPOINT';
    return 'PROTOCOLO';
  }
  if (etapa==='https') return /^[0-9A-Z]{5}$/.test(codigo||'')?'CONSULTA_'+codigo:'NEON_HTTPS';
  return etapa === 'consulta' ? 'CONSULTA' : 'CONEXAO';
}

export function conexaoMapa(valor,producao=false) {
  const s = valor.trim();
  const url = new URL(s);
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname.endsWith('.neon.tech')
      || url.pathname !== '/neondb' || !url.username || !url.password
      || /^\*+$/.test(decodeURIComponent(url.password))
      || !['require','verify-full'].includes(url.searchParams.get('sslmode'))) throw Error('URL_INVALIDA');
  if (url.username !== (producao?'mapa_vercel_prod':'mapa_vercel')) throw Error('PAPEL');
  // O endpoint direto do mesmo compute difere somente pelo sufixo no primeiro rótulo.
  url.hostname=url.hostname.replace(/^(ep-[a-z0-9-]+)-pooler\./,'$1.');
  return url.href;
}
