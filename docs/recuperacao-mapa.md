# Recuperação do Mapa de salas

A pasta raiz na Vercel é `frontend`. Manter a inclusão de arquivos externos à raiz para a função importar `backend`. O totem é servido localmente em `/totem.html`. A função `/api/piloto` atende o mapa e as chaves. As demais APIs continuam encaminhadas ao servidor do portal no Render e dependem da disponibilidade dele.

## Validação em Preview

1. Usar a branch Git `recuperacao/mapa-producao` e conferir se a branch Neon `teste-vercel` ainda existe. A criação indicava exclusão automática após sete dias.
2. Vincular o segredo `MAPA_NEON_URL` apenas à prévia dessa branch Git. Usar a conexão de teste de `mapa_vercel` em `neondb`, com SSL. Reimplantar a prévia após salvar o segredo. Sem configuração a API retorna 503.
3. Abrir `/api/piloto?op=totem`, `/totem.html`, `/mapa.html` e `/mapa.html#chaves` no mesmo domínio de prévia. Conferir os registros de teste, os turnos, a troca de data, a retirada, a devolução e o relatório. Não distribuir o QR de teste.
4. Para testes locais, executar `npm ci --prefix frontend` e `node --test backend/neon-mapa.test.js backend/previa.test.js` na raiz do repositório. O transporte do Neon é simulado.

## Produção futura

Antes da ativação, validar o plano para uso institucional, confirmar o domínio e a branch de produção, preservar uma cópia dos dados e registrar a implantação anterior. Não promover a prévia. Após aprovação, usar integração pela main.

A API exige `production`, branch `main`, domínio `portal-inovacao-senac-salto-fronten.vercel.app` e segredo exclusivo `MAPA_NEON_PRODUCAO_URL` em Production. Usar a branch Neon production com papel próprio `mapa_vercel_prod`. Conferir permissões mínimas para autenticação, sessões e as duas funções do schema mapa. Nunca usar a conta proprietária ou copiar dados de teste. Não há migração de dados nesta alteração.

Depois da ativação, comparar a grade com o mapa oficial antes de publicar qualquer planilha. Conferir o painel e substituir o QR do balcão pelo SVG do domínio oficial. Se a tela ainda mostrar o Render, reabrir o endereço original no equipamento. Consultas automáticas a cada 15 minutos, nova tentativa após 2 minutos quando não há grade do dia, atualização ao recuperar conexão e na virada do dia em São Paulo. A troca manual de turno solicita dados se passou pelo menos um minuto. A indicação de chave pode ficar defasada. Não há reprodução de vídeos nesta etapa.

Em caso de falha, suspender novas publicações, preservar os registros e usar a contingência local. Reverter a implantação anterior também restaura o redirecionamento para o Render e não desfaz gravações no Neon.
