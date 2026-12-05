# Apoio, contatos e transparência

Esta versão usa três ofertas: R$ 19,90 único, R$ 29,90/mês em destaque e pré-selecionado, e R$ 49,90 único. A opção mensal fica indisponível sem um plano mensal oficial verificado. Nenhuma alteração foi feita no painel da Perfect Pay. O Pix direto foi retirado conforme solicitado.

## Dados e ativação

1. Aplicar `supabase/migrations/003_support.sql` após as migrações 001 e 002. É aditiva: preserva os registros e indicadores anteriores. A migração foi testada em PostgreSQL local via PGlite; não foi aplicada automaticamente à base de produção.
2. Manter as configurações Supabase, APP_TOKEN_SECRET e CRON_SECRET privadas no servidor. Nunca commitar `.env*` com valores reais. `.env.example` contém apenas configuração de exemplo.
3. A liberação comercial do produto PPPBFR59 continua manual. `PERFECTPAY_CHECKOUT_ENABLED=true` só deve ser usado após a liberação e verificação dos checkouts.
4. Para R$ 29,90/mês, preencher `PERFECTPAY_MONTHLY_2990_URL`, `PERFECTPAY_MONTHLY_2990_PLAN_CODE` e marcar `PERFECTPAY_MONTHLY_2990_VERIFIED=true` somente depois de verificar valor e recorrência no plano oficial. Os links únicos conhecidos são recusados nos campos mensais. Sem isso a opção fica pendente, mesmo se os apoios únicos estiverem liberados.
5. Configurar `NEXT_PUBLIC_META_PIXEL_ID`, `META_ACCESS_TOKEN` e `META_API_VERSION` e executar um novo build. Sem configuração não há envio à Meta. Para homologação da CAPI, usar META_TEST_EVENT_CODE. Não configurar simultaneamente um segundo Purchase automático na Perfect Pay com outro event_id sem uma estratégia de deduplicação.
6. Publicar depois de aplicar a migração. A rotina existente de manutenção também chama `cleanup_support_data` e `dispatchSupportMeta`.

## Destinação e custos

`src/content/support.json` guarda a declaração editorial. Os 70% para ração/cuidados e 30% para custos do projeto e trabalho do responsável são **intenção futura**, não custo comprovado nem gasto realizado. Até agora a finalidade declarada era materiais educativos/manutenção. Não existem custos comprovados de ração, consulta ou castração fornecidos pelo responsável. Por isso o site não promete quantidade de itens comprados por contribuição.

Só marcar `costsVerified=true` e preencher as frases de `impacts` após documentar custos reais em `costEvidence`. Não inserir dados privados ou comprovantes com informações pessoais no arquivo de configuração.

## Download e consentimento

O formulário oferece nome + e-mail **ou** WhatsApp. A autorização para armazenar contato é obrigatória somente para enviar o formulário; novidades são opcionais, sem marcação prévia. `guide_leads` guarda a versão e data do consentimento. O PDF é entregue no site e a página `/obrigado` convida ao apoio mensal; não existe disparo automático de mensagens.

`Baixar sem cadastro` e a rota de download anterior preservam o acesso gratuito. Nome e contato não entram na URL nem nos eventos da Meta. Os contatos não têm leitura pública e expiram após 180 dias pela rotina de manutenção.

## Meta Pixel e Conversions API

- Publicidade exige escolha separada. Sem autorização, não se carrega fbevents.js nem se cria visitante publicitário.
- PageView usa o mesmo UUID no Pixel (eventID) e CAPI (event_id).
- InitiateCheckout só é criado após o servidor validar uma oferta liberada e registrar a tentativa; o preço vem da configuração no servidor.
- O parâmetro `sck` contém o ID aleatório da tentativa somente para visitantes com consentimento. Ao conferir a venda, use esse identificador, se disponível, para vinculá-la. A ausência desse identificador não impede o recebimento financeiro; apenas não permite atribuir Purchase ao visitante.
- Purchase nasce somente em `record_support_receipt`, após conferência por administrador autenticado, com referência única da venda, evidência e identificação do administrador. `purchase-<UUID do recibo>` é compartilhado pelo Pixel e CAPI. Nenhuma rota pública aceita Purchase declarado pelo navegador.
- A fila CAPI tem bloqueio de concorrência, repetição com o mesmo ID e confirmação de envio. Duplicatas financeiras não criam nova conversão. Devoluções cancelam eventos ainda não enviados, sem prometer desfazer eventos já entregues à Meta.
- O navegador consulta apenas a própria tentativa, protegida por token; só emite Purchase se o servidor confirmou e o consentimento permanece válido. Retornos do checkout e a página de obrigado não são prova de pagamento.
- Revogar bloqueia o navegador, cancela envios pendentes e remove a associação publicitária das tentativas. Falhas de sincronização são mostradas para nova tentativa. A rotina expira consentimentos após 90 dias sem renovação.

## Confirmação manual e webhook

A documentação pública da Perfect Pay diz que o `token` já fornecido é um **Public token**, identificador estático que **não autentica** o envio. Ela remete as instruções do `X-Webhook-Signature` e Signing secret à tela de edição do webhook. Como o painel não deve ser acessado e não há esse contrato/segredo disponível, não foi inventado algoritmo nem aceita autenticação pelo token público. `/api/webhooks/perfectpay` responde 503 e não grava confirmações. Não cadastrar esse endpoint como ativo ainda.

O caminho operacional implementado é links oficiais + confirmação manual no painel administrativo do site:

1. Conferir o recebimento real na Perfect Pay.
2. Entrar em `/admin`, seção **Perfect Pay e transparência**.
3. Informar referência da venda, valor, data/hora, evidência textual da conferência e, se houver, UUID da tentativa (`sck`).
4. Confirmar a verificação. A gravação é transacional e auditada; valores incompatíveis com a tentativa ou referências conflitantes são recusados. Pagamento devolvido não volta a pago por repetição.

Os indicadores legados permanecem separados para não alterar resultados históricos. A tabela de conferências mostra os últimos 100 registros do novo fluxo. A API e os testes não substituem a conferência real do pagamento.

## Transparência mensal

O administrador cadastra mês, entradas, saídas, descrição de despesas e links públicos de comprovantes/fotos. Rascunhos não aparecem em `/transparencia`. A página informa quando não há dados, sem apresentar ausência de informação como arrecadação zero. Os valores publicados são declarados pelo responsável, não calculados automaticamente dos recibos.

Os documentos devem estar anonimizados antes da publicação. Usar URLs HTTPS públicas sem parâmetros de acesso. O campo aceita uma linha por documento: `receipt | Nome | https://.../nota.pdf` ou `photo | Nome | https://.../foto.jpg`. Não enviar senhas, chaves, CPF completo ou links privados assinados. O administrador pode corrigir ou despublicar um demonstrativo.

## Verificações

Executar `pnpm typecheck`, `pnpm test`, `pnpm build`. `pnpm test:e2e` cria um build isolado sem credenciais reais, com Pixel fictício interceptado pelos testes, e verifica desktop/celular. Depois de E2E, executar novo build com as variáveis corretas antes de usar `.next` fora dos testes. Deploys a partir do GitHub devem executar seu próprio build.

Fontes de contrato: https://app.perfectpay.com.br/docs/api/webhooks?format=perfect_pay e https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events .
