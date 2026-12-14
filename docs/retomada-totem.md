# Retomada gradual do totem do Senac Salto

## Antes do retorno dos serviços

A versão publicada continua no endereço oficial. Esta branch é uma candidata para validação, sem migração. Na prévia da Vercel de `otimizacao/totem-resiliente`, abrir `/totem.html` no endereço da implantação. A tela identifica a demonstração e mostra 6, 7 e 10 aulas fictícias. A função de demonstração aceita somente a leitura da grade, sem segredo do Neon. Não configurar variáveis de produção nessa prévia.

1. Em uma máquina de teste, abrir a prévia online em perfil persistente. Verificar os três turnos. Aguardar a instalação do service worker em Aplicativo → Service Workers e recarregar online.
2. Em Rede, simular Offline e recarregar o endereço exato sem parâmetros. Conferir o aviso com hora da cópia, as salas e os traços nas chaves. Retornar ao modo online. Validar também no equipamento vertical, incluindo reinício no mesmo perfil. A proteção depende do armazenamento do navegador e de uma primeira carga bem-sucedida. A proteção da prévia pode exigir autenticação.
3. Sem a grade do dia, a tela avisa que está aguardando. Nenhuma escrita fica em fila. A cópia local só contém dados da grade pública do dia, sem sessões ou retirantes.
4. No repositório, com Node 22 ou superior, executar `npm ci --prefix frontend` e `node --test backend/neon-mapa.test.js backend/previa.test.js backend/resiliencia.test.js`. O teste simula os serviços e o navegador.

## Quando Render e Supabase voltarem

1. Registrar consumo inicial por serviço e data de renovação. Verificar se a API principal do Render e o Supabase estão disponíveis. Verificar os logs do antigo piloto, interromper downloads antigos e conferir atalhos nos equipamentos. Não restaurar o redirecionamento do totem para o piloto.
2. Validar em uma implantação isolada do backend com a versão desta branch. Conferir permissões e contrato da função pública totem_api, inclusive campos vazios, tamanho da resposta e imagens embutidas. Não copiar o banco de produção para a demonstração. Na prévia integrada, usar a branch de recuperação habilitada no código com credencial do Neon de testes, em projeto isolado com a rota de conteúdo apontando para o backend de teste. Confirmar essa rota antes de testar inscrições. A prévia fictícia não consulta conteúdo real.
3. Após validação e aprovação de publicação, integrar a versão ao portal mantendo os controles desligados. A Vercel usa a raiz frontend e o Render deve executar backend/server.js com seus módulos. Conferir a grade oficial antes de ligar conteúdo adicional.
4. Ativar um grupo por vez, registrando métricas. A ausência da variável significa desligado. Para ligar, usar exatamente `sim`. Aplicar cada mudança com uma nova implantação do serviço correspondente.

| Ordem | Serviço | Variável | Verificação |
|---|---|---|---|
| 1 | API principal no Render | TOTEM_CONTEUDO_ATIVO | GET /api/totem/conteudo responde com itens, horários, avisos e fotos. Repetir com If-None-Match e o ETag recebido. Esperar 304 se inalterado. |
| 2 | Vercel | TOTEM_CONTEUDO_ATIVO | Reabrir o totem e conferir notícias, horários e oficinas. Não registrar inscritos reais para testar. |
| 3 | Render | TOTEM_GALERIA_ATIVA | Verificar moderação, imagens publicadas e remoção. Cache privado de imagens públicas por até 5 minutos. |
| 4 | Render | TOTEM_VIDEOS_ATIVOS | Testar um MP4 pequeno e versionado do bucket totem-videos, conferir CORS, cache em disco e repetição após reinício. Só depois testar os dois espaços. |

Os controles da galeria e dos vídeos são para o conteúdo do totem. Não desativam o acesso direto a arquivos armazenados. Imagens de notícias, cursos e oficinas podem estar incorporadas ao retorno do Supabase. Uma resposta 304 reduz a transferência para o navegador. O Render ainda consulta o Supabase para recalcular a versão quando seu cache expira ou o processo reinicia.

## Acompanhamento e recuo

- Grade Neon a cada 15 minutos com a tela visível. Interações, reconexão e virada de data podem gerar leituras extras. Após falha, novas tentativas em 2, 4, 8 e até 15 minutos. O conteúdo opcional tem ciclo independente de 30 minutos. O cache do Render é de 15 minutos por processo, com pausa de 5 minutos após falha. Alterações no conteúdo podem levar até cerca de 45 minutos em condições normais.
- Durante sete dias, registrar por dia as horas ligadas, o número de telas, GB de saída por serviço, tráfego com e sem cache do Supabase, uso de computação e requisições, erros e downloads completos por URL. Incluir outros projetos que compartilhem a franquia. Conferir os limites vigentes nos painéis. Estimar o mês com a média diária vezes os dias do ciclo e reservar margem para eventos.
- Se houver download repetido, desativar primeiro vídeos e depois galeria. Para voltar apenas às salas, desligar TOTEM_CONTEUDO_ATIVO na Vercel, reimplantar e recarregar o totem. Se necessário, desligar a mesma variável no Render. Preservar MAPA_NEON_PRODUCAO_URL e os registros do Neon. Para regressão de código, voltar à implantação de contingência de 14/12/2026, commit 1a97944. Em testes de reversão offline, remover apenas o worker do totem e seu cache local, sem limpar dados de outros sistemas.
