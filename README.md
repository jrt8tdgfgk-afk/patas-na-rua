# Projeto Patas na Rua

## Fluxo atual de apoio

Três opções na página: R$ 19,90 único, R$ 29,90/mês pendente e R$ 49,90 único. Checkout oficial Perfect Pay, conciliação manual autenticada, formulário opcional para o guia, consentimento publicitário separado e prestação de contas em `/transparencia`. Sem Pix direto.

A divisão 70%/30% é intenção futura declarada, não gasto comprovado. Não existem preços de ração/cuidados validados para prometer impacto por valor. Não usar planos únicos como assinatura.

**Antes de ativar esta versão:** aplicar a migração aditiva `003_support.sql` e seguir [OPERAÇÃO_APOIO](./OPERACAO_APOIO.md). Nenhuma aprovação de produto ou configuração no painel Perfect Pay é feita por este código.

Testes: `pnpm typecheck`, `pnpm test`, `pnpm build`; navegador: `pnpm test:e2e`. Variáveis reais ficam fora do Git.

## Histórico técnico do checkout anterior

Os detalhes abaixo documentam a integração AbacatePay anterior, preservada para compatibilidade. Eles não habilitam o novo checkout Perfect Pay.

# Projeto Patas na Rua — plataforma de testes

Aplicação Next.js App Router + TypeScript + Tailwind, Supabase e AbacatePay **v2**, exclusivamente Pix. Reutiliza o PDF e a identidade visual já produzidos. Não foi publicada nem foram habilitados recebimentos reais.

## Iniciar localmente

Requisitos: Node.js 24 LTS e pnpm 11. O lockfile acompanha o projeto.

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
pnpm dev
```

Acesse `http://127.0.0.1:3000` e configure `APP_URL=http://127.0.0.1:3000` em `.env.local`. A origem deve coincidir exatamente, incluindo porta. O guia funciona sem credenciais. O checkout e a administração recusam operações enquanto os serviços não estiverem configurados; não existem QR Codes ou indicadores financeiros fictícios na aplicação.

No Windows, o build usa Webpack porque o Turbopack encontrou falha ao iniciar um subprocesso de CSS neste ambiente. `pnpm build` já inclui a opção. Se o pnpm local tentar recriar links fora da pasta autorizada, os equivalentes diretos são `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/vitest/vitest.mjs run` e `node node_modules/next/dist/bin/next build --webpack`.

## Supabase e administrador

**Criação automática preparada:** após preencher a conexão Supabase e aplicar as migrações abaixo, execute `node scripts/create-admin.mjs` nesta pasta. O comando usa `ADMIN_EMAIL` (padrão: `patasnarua9@gmail.com`), gera senha forte, cria a conta e autoriza o administrador. Só declara sucesso após essas etapas. E-mail e senha ficam em `work/acesso-administrador.txt`, excluído do Git e do ZIP. Transfira a senha para seu gerenciador e remova esse arquivo local. O comando não cria uma caixa de e-mail, não envia mensagens e não redefine contas existentes. Sem credenciais, ele encerra sem criar conta ou senha de acesso fictícia. Como alternativa, siga o cadastro manual abaixo.

1. Crie um projeto no [Supabase](https://supabase.com/dashboard).
2. No SQL Editor, aplique **uma vez**, em ordem, `supabase/migrations/001_core.sql` e `002_storage.sql`. Elas criam o projeto inicial, tabelas, funções transacionais, RLS e bucket de arquivos públicos. Não reaplique a primeira migração em banco existente.
3. Preencha `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. A chave service role é somente do servidor.
4. Em Authentication, crie/convide uma conta de administrador e configure a senha pelo fluxo do Supabase. Desabilite inscrições públicas se não forem necessárias. Não há senha padrão no código.
5. Copie o UUID dessa conta e execute, substituindo o identificador abaixo:

```sql
insert into public.administrators(user_id)
values ('UUID-REAL-DA-CONTA-CRIADA');
```

6. Entre em `/admin`. A identidade é verificada com `getUser` e a tabela de administradores em toda operação protegida. Contas sem autorização não ganham acesso ao painel.

Os uploads passam por autorização administrativa, URL assinada, limite de 20 MB e validação de assinatura do arquivo antes de associá-lo ao projeto. O bucket contém apenas material público. Não envie documentos pessoais ou arquivos privados. Novos projetos começam inativos: configure nome, descrição, slug, arquivos e valores antes de ativá-los. Os arquivos padrão são os materiais do Patas na Rua, não novos materiais inventados para futuros projetos.

## AbacatePay de teste

1. Crie sua conta em [AbacatePay](https://www.abacatepay.com/) e siga a [verificação de conta](https://docs.abacatepay.com/pages/comecar/conta-e-verificacao). Verifique os requisitos atuais diretamente na plataforma; este projeto não declara a conta aprovada.
2. No [modo de teste](https://docs.abacatepay.com/pages/comecar/modo-teste), gere chave com permissões `TRANSPARENT:CREATE` e `TRANSPARENT:READ`. A chave de desenvolvimento tem prefixo `abc_dev_`.
3. Preencha `ABACATEPAY_API_KEY` somente em `.env.local` ou no gerenciador de segredos da hospedagem. Mantenha `PAYMENTS_MODE=test` e `ENABLE_LIVE_PAYMENTS=false`.
4. Gere três segredos aleatórios independentes de pelo menos 32 caracteres para `APP_TOKEN_SECRET`, `ABACATEPAY_WEBHOOK_SECRET` e `CRON_SECRET`. Exemplo local: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Não compartilhe o resultado no chat, no repositório ou em capturas de tela.
5. Para o teste integrado, disponibilize um endereço HTTPS acessível pela AbacatePay em ambiente de homologação e ajuste `APP_URL`. Nenhum endereço foi publicado nesta entrega.
6. Cadastre um webhook **v2 no ambiente de teste** em `https://SEU-ENDERECO/api/webhooks/abacatepay`. Configure o mesmo segredo do servidor. Se o painel fornecer o segredo pela URL, use `?webhookSecret=SEU_SEGREDO`; prefira cabeçalho `X-Webhook-Secret` quando suportado e restrinja logs de URLs no proxy. O servidor aceita ambos e exige também `X-Webhook-Signature` HMAC-SHA256.
7. Assine os eventos `transparent.completed`, `transparent.refunded`, `transparent.disputed` e `transparent.lost`. Não existe evento de expiração usado por esta aplicação; a expiração decorre de `expiresAt` e manutenção.
8. Gere um Pix pela página. Obtenha seu `provider_id` na tabela `contributions` ou no painel AbacatePay. Simule somente uma cobrança de teste:

```powershell
pnpm exec tsx scripts/simulate-payment.ts pix_char_ID_DA_COBRANCA
```

9. Verifique evento autenticado em `payment_events`, cobrança `PAID` e confirmação no modal. O script não marca o banco como pago: isso depende do webhook real. Testes são contados separadamente no dashboard e não entram no total arrecadado real.

## Contrato financeiro e operação

**Alternativa para homologação no computador:** a [CLI oficial AbacatePay](https://www.abacatepay.com/cli) permite encaminhar eventos de teste ao localhost sem publicar o site. Após instalar a CLI e autenticar com `abacatepay login`, configure `abacatepay listen --forward-to` para o endpoint local `/api/webhooks/abacatepay`. Esta aplicação exige segredo privado além da assinatura: a URL de encaminhamento deve incluir `?webhookSecret=VALOR_LOCAL_DE_ABACATEPAY_WEBHOOK_SECRET`. Não copie o segredo para o chat. A CLI não inclui esse parâmetro automaticamente e não repete entregas com falha; confira resposta HTTP 200. O domínio HTTPS é necessário para o webhook público normal, mas não para esse encaminhamento local de testes. O projeto continua exigindo a chave de API de teste e o Supabase para gerar e persistir cobranças. A alternativa CLI ainda não foi executada contra uma conta nesta entrega.

- `POST /api/contributions`: valida inteiros em centavos, mínimo oficial 100, máximo próprio configurável (padrão R$ 1.000). O teto não é apresentado como limite oficial AbacatePay.
- Uma tentativa é reservada no banco antes de `/v2/transparents/create`. Token aleatório de 256 bits permite consultar apenas essa tentativa; o servidor armazena HMAC, não o token. O navegador conserva a tentativa em `sessionStorage` para retomar no mesmo separador.
- `externalId` da AbacatePay não é idempotente depois de PAID/EXPIRED. Por isso, repetir o identificador local nunca chama a criação novamente. Não remova uma tentativa incerta para tentar cobrar outra vez.
- Timeouts ou respostas ambíguas ficam em `CREATION_UNKNOWN`/`CREATING`. **Exigem conciliação operacional:** verifique a cobrança no painel AbacatePay pelo `external_id`, valor e ambiente antes de qualquer associação manual no banco. Não há associação automática baseada apenas em um ID fornecido pelo navegador. O endpoint oficial `check` não retorna o valor. Depois de uma associação verificada, solicite reenvio do webhook. Não marque PAID manualmente como atalho.
- O webhook verifica corpo bruto + HMAC oficial + segredo privado + ambiente + identificador + valor. Consulta o estado na API e chama função SQL transacional com bloqueio da cobrança. A confirmação não é decidida pelo navegador. Eventos antecipados recebem 503 para nova tentativa; duplicados válidos recebem 200.
- Reenvios com novo ID não duplicam confirmação nem evento Meta. Estados de devolução/disputa impedem retorno a PAID. Registros conservam taxa e líquido somente quando o gateway os fornece.
- O modal consulta o banco a cada 5 segundos. Expiração local esconde o QR; uma confirmação tardia autenticada pode atualizar para PAID. Mantenha o webhook e a manutenção operacionais.
- O limite por origem usa cabeçalho confiável da Vercel. Fora dela, há limite global conservador; configure um adaptador de proxy confiável antes de usar outra hospedagem.
- Rotina `/api/jobs/maintenance`, protegida por `Authorization: Bearer CRON_SECRET`, expira pendências, elimina dados de rastreamento antigos e reenvia a fila Meta. `vercel.json` agenda execução diária; ajuste frequência conforme o plano e monitore falhas. O webhook também dispara envio imediato após responder.

## Dashboard e relatórios

Os filtros sempre exigem um projeto. Totais excluem `dev_mode=true`; receitas consideram o estado atual PAID, removendo devoluções/disputas. Períodos de receita usam a confirmação, enquanto o CSV e a conversão usam a criação da cobrança. O período é inclusivo em datas de America/Fortaleza, limitado a 366 dias. A conversão mostrada é paga/gerada por coorte, não uma taxa inventada de visitantes únicos.

CSV protegido: valores monetários em centavos, identificadores, estado, ambiente, datas, campanha e origem; sem tokens, segredos ou dados de navegador. Limite de 100 mil registros por exportação: reduza o período se necessário. Campos são protegidos contra injeção de fórmulas. Downloads medem requisições, não pessoas únicas; o arquivo público direto não gera essa métrica.

## Privacidade e Meta

`CONTACT_EMAIL=patasnarua9@gmail.com` configura rodapé e páginas legais sem editar código. Nome público: Projeto Patas na Rua. Não foi inventado CNPJ ou divulgado CPF. As páginas sinalizam a identificação ainda incompleta.

Meta é opcional e desligado até consentimento. Configure `NEXT_PUBLIC_META_PIXEL_ID`, `META_ACCESS_TOKEN`, versão Graph suportada em `META_API_VERSION` e, para homologação, `META_TEST_EVENT_CODE`. A versão deve ser confirmada no app Meta antes da ativação. Os eventos PageView, InitiateCheckout, PixCreated e Purchase são distintos. Purchase usa `purchase-ID_INTERNO` no navegador e na outbox do servidor para deduplicação. Cobranças de teste não são enviadas pela CAPI sem código de evento de teste.

Só registre dados opcionais após consentimento; a recusa preserva download e checkout. Revogação cancela envios futuros pendentes da tentativa acessível neste navegador e limpa identificadores locais conhecidos. Não desfaz dados já transmitidos. Os cookies essenciais de sessão administrativa são HttpOnly/SameSite; não há dados de cartão. Dados de rastreamento de cobranças duram 30 dias; eventos de navegação, 90 dias, sujeitos à execução da manutenção. Prazos financeiros e identificação do controlador precisam de revisão antes da operação comercial.

## Verificação

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Os testes usam fixtures explicitamente separadas do runtime e PostgreSQL local via PGlite. E2E inicia e encerra o servidor de produção local, testa desktop/celular, PDF real, estados Pix, cópia do código e acesso administrativo recusado. Os cenários de QR e confirmação no navegador interceptam o contrato HTTP e **não substituem** teste integrado com credenciais. Veja `RELATORIO_DE_TESTES.md` para o resultado executado.

## Publicação futura na Vercel — somente após autorização

Importe esta pasta como raiz de um projeto Next.js, instale pelo lockfile, use `pnpm build`, configure as variáveis no ambiente correto e mantenha homologação separada da produção. `NEXT_PUBLIC_*` entra no bundle no build; refaça o build após alterações dessas variáveis. Segredos restantes ficam no servidor. Configure domínio HTTPS, URL exata, Supabase, webhook v2 por ambiente e cron. Não foi feito deploy nesta entrega.

Antes de recebimentos reais: autorização expressa do responsável, aprovação da conta AbacatePay, identificação jurídica/endereço regularizados, revisão dos documentos legais e teste integrado de ponta a ponta. Esta versão exige CNPJ público de 14 dígitos para habilitar produção, preservando a instrução de não publicar CPF. Não altere essa trava sem definir uma estrutura jurídica compatível.

`pnpm check:production` lista pendências sem revelar segredos. Só após resolver e aprovar: chave de produção, `PAYMENTS_MODE=production`, `ENABLE_LIVE_PAYMENTS=true` e `BUSINESS_IDENTITY_CONFIRMED=true`. Esses valores **não foram ativados**. Validar a configuração não equivale a autorização de publicação.

## Fontes técnicas oficiais

- [Criar Pix v2](https://docs.abacatepay.com/pages/transparents/create)
- [Consultar cobrança](https://docs.abacatepay.com/pages/transparents/check)
- [Simular pagamento](https://docs.abacatepay.com/pages/transparents/simulate-payment)
- [Eventos transparentes](https://docs.abacatepay.com/pages/webhooks/events/transparent)
- [Segurança do webhook](https://docs.abacatepay.com/pages/notificacoes/seguranca)
- [Supabase Auth no servidor](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Deduplicação Meta](https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events)

As fotografias e ilustrações do material são imagens geradas para a comunicação do projeto; não documentam resgates realizados. Fontes locais e respectivas licenças estão em `public/fonts`.
